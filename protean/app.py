"""Wiring — builds one Protean from its parts. Gateways call `respond()`.

This file is the assembly diagram in code: config → db → tools → memory →
session → loop. If you want to understand the repo in one place, start here.
"""

from __future__ import annotations

from protean.config import Settings, load_settings
from protean.db import connect
from protean.loop.agent import LoopResult, Observer, run_loop
from protean.loop.models import get_client
from protean.ops.tracing import Tracer, compose
from protean.runtime.session import Session
from protean.tools import build_registry


class Protean:
    def __init__(self, settings: Settings | None = None, client=None, conn=None):
        # `client` and `conn` are injectable: tests swap in a scripted model,
        # the dashboard injects a cross-thread connection. Same seam either way.
        self.settings = settings or load_settings()
        self.settings.ensure_home()
        self.conn = conn or connect(self.settings.home)
        self.client = client or get_client(self.settings)

        # Memory first: the memory-management tools need it.
        from protean.memory import Memory

        self.memory = Memory(self.conn, self.settings, self.client)
        self.tools = build_registry(self.conn, self.settings, self.memory)
        self.mcp_bridge = getattr(self.tools, "mcp_bridge", None)
        self.session = Session(self.settings, memory=self.memory)
        self.tracer = Tracer(self.settings)

    def close(self) -> None:
        """Release external resources (MCP subprocesses). Called when the
        dashboard rebuilds the agent after a settings change."""
        if self.mcp_bridge is not None:
            self.mcp_bridge.close()

    def respond(
        self,
        user_message: str,
        observer: Observer | None = None,
        source: str = "cli",
        stream: bool = False,
    ) -> LoopResult:
        """One full turn: assemble working memory → run the loop → persist.
        `source` tags which gateway the message arrived through (cli or
        dashboard), so the unified chat can show its origin.
        `stream=True` streams the reply text token by token to the observer.
        Everything that happens is both shown (observer) and recorded (tracer)."""
        # capture the gate decision as it flows by, so we can persist it with
        # the turn (the reopened-thread telemetry the dashboard shows live)
        import time
        import uuid

        captured: dict = {"tokens_in": 0, "tokens_out": 0, "first_token_at": None}
        run_id = uuid.uuid4().hex

        def _capture(kind, ev):
            if kind == "gate":
                captured["gate"] = {"decision": ev.get("decision"), "reason": ev.get("reason")}
            elif kind == "llm":
                usage = ev.get("usage", {})
                captured["tokens_in"] += usage.get("in", 0)
                captured["tokens_out"] += usage.get("out", 0)
            elif kind == "text" and captured["first_token_at"] is None:
                captured["first_token_at"] = time.perf_counter()

        notify = compose(observer, self.tracer.event, _capture)
        t0 = time.perf_counter()

        with self.tracer.turn(user_message, run_id=run_id):
            system = self.session.build_system(user_message, notify=notify)
            # Working memory is a bounded window: only the last N turns (2 rows
            # each) enter the prompt, so context/cost/latency stay flat no matter
            # how long the conversation runs. Older turns live in state.db and
            # come back via the retrieval gate + episodic memory when relevant.
            window = self.settings.history_turns * 2
            messages = self.session.history[-window:] + [{"role": "user", "content": user_message}]

            try:
                result = run_loop(
                    client=self.client,
                    model=self.settings.model,
                    system=system,
                    messages=messages,
                    tools=self.tools,
                    max_iterations=self.settings.max_iterations,
                    max_tokens=self.settings.max_tokens,
                    observer=notify,
                    stream=stream,
                    thinking=self.settings.loop_thinking,
                )
            except Exception as exc:
                # A failed real run is still an online-evaluation data point:
                # otherwise the Error-rate denominator would hide failures.
                failed_latency_ms = int((time.perf_counter() - t0) * 1000)
                self.tracer.event("error", {"kind": type(exc).__name__, "message": str(exc)[:240]})
                self.tracer.end_turn("", 0, run_id=run_id, latency_ms=failed_latency_ms)
                try:
                    from protean.ops.trajectory_eval import evaluate_run

                    evaluate_run(
                        home=self.settings.home,
                        run_id=run_id,
                        session_id=self.session.session_id,
                        source=source,
                        message=user_message,
                        reply="",
                        provider=self.settings.provider,
                        model=self.settings.model,
                        tool_calls=[],
                        iterations=0,
                        latency_ms=failed_latency_ms,
                        ttft_ms=None,
                        tokens_in=captured["tokens_in"],
                        tokens_out=captured["tokens_out"],
                        run_error=type(exc).__name__,
                    )
                except Exception:
                    pass
                raise

            def _status(out: str) -> str:
                low = (out or "").lower()
                return (
                    "error"
                    if ("failed" in low or "timed out" in low or low.startswith("error"))
                    else "ok"
                )

            latency_ms = int((time.perf_counter() - t0) * 1000)
            ttft_ms = (
                int((captured["first_token_at"] - t0) * 1000)
                if captured["first_token_at"] is not None
                else None
            )
            meta = {
                "run_id": run_id,
                "gate": captured.get("gate"),
                "iterations": result.iterations,
                "latency_ms": latency_ms,
                "ttft_ms": ttft_ms,
                "tokens_in": captured["tokens_in"],
                "tokens_out": captured["tokens_out"],
                "tools": [
                    {"tool": c["tool"], "status": _status(c["output"])} for c in result.tool_calls
                ],
                # which brain answered this turn — so a reopened thread (or a
                # thread you switched models mid-way) shows it per card.
                "model": self.settings.model,
                "provider": self.settings.provider,
            }
            self.session.add_exchange(
                user_message, result.reply, tool_calls=result.tool_calls, source=source, meta=meta
            )
            if self.memory is not None:
                self.memory.maybe_consolidate(notify=notify)
                self.memory.export_markdown()  # keep MEMORY.md in sync

        self.tracer.end_turn(
            result.reply,
            result.iterations,
            run_id=run_id,
            latency_ms=latency_ms,
            ttft_ms=ttft_ms,
            tokens_in=captured["tokens_in"],
            tokens_out=captured["tokens_out"],
        )
        # Online trajectory evaluation is evidence-first and best-effort.  It
        # records a separate outcome after the reply, never blocks the user.
        try:
            from protean.ops.trajectory_eval import evaluate_run

            evaluate_run(
                home=self.settings.home,
                run_id=run_id,
                session_id=self.session.session_id,
                source=source,
                message=user_message,
                reply=result.reply,
                provider=self.settings.provider,
                model=self.settings.model,
                tool_calls=result.tool_calls,
                iterations=result.iterations,
                latency_ms=latency_ms,
                ttft_ms=ttft_ms,
                tokens_in=captured["tokens_in"],
                tokens_out=captured["tokens_out"],
            )
        except Exception:
            pass
        # Gateways use these durable, per-run measurements for their UI and
        # feedback control. LoopResult intentionally remains a small carrier.
        result.run_id = run_id
        result.ttft_ms = ttft_ms
        result.latency_ms = latency_ms
        result.tokens_in = captured["tokens_in"]
        result.tokens_out = captured["tokens_out"]
        return result
