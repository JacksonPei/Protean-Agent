"""Online evaluation for real Agent trajectories.

This is deliberately separate from ``tests/``.  Tests and benchmarks answer
"did a version regress on a fixed task set?"; this module answers "what
happened on this real run, and what evidence do we have?".  The evaluator is
best-effort: an evaluation failure must never make a user-facing turn fail.
"""

from __future__ import annotations

import json
import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

SCHEMA_VERSION = 1


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def _append(path: Path, record: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as file:
        file.write(json.dumps(record, ensure_ascii=False, default=str) + "\n")


def _status(passed: bool | None, reason: str, **extra: Any) -> dict[str, Any]:
    return {"status": "pass" if passed else "fail" if passed is False else "unknown", "reason": reason, **extra}


def _semantic_judge(
    message: str,
    reply: str,
    tool_calls: list[dict],
    provider: str,
    model: str,
    home: Path,
) -> dict[str, Any] | None:
    """Optional judge for semantic-only metrics.

    It runs only when ``PROTEAN_TRAJECTORY_JUDGE=1``.  The prompt gives the
    judge the actual tool receipts, rather than inferring execution facts from
    a reply alone.
    """
    from protean.config import Settings
    from protean.loop.models import get_client

    receipts = [
        {"tool": call.get("tool"), "output": str(call.get("output", ""))[:800]}
        for call in tool_calls
    ]
    prompt = f"""You evaluate one real agent trajectory. Return JSON only.

User request: {message[:2000]}
Assistant reply: {reply[:4000]}
Tools that really ran (ground truth): {json.dumps(receipts, ensure_ascii=False)}

Return exactly:
{{"hallucination": true|false|null, "tool_routing_correct": true|false|null,
  "reason": "short reason"}}

Use null whenever the trajectory has no source of truth. A truthful claim about
an action in the tool receipts is not a hallucination."""
    # Judge the trajectory with the same provider/model that produced it.  The
    # dashboard toggle only decides whether the Judge runs; it never introduces
    # a second hidden model configuration or a second API key.
    settings = Settings(provider=provider, model=model, small_model="", home=home)
    try:
        response = get_client(settings).messages.create(
            model=settings.model,
            max_tokens=300,
            messages=[{"role": "user", "content": prompt}],
        )
        text = "".join(block.text for block in response.content if getattr(block, "type", "") == "text")
        value = json.loads(text[text.index("{") : text.rindex("}") + 1])
        return {
            "hallucination": value.get("hallucination") if value.get("hallucination") in (True, False) else None,
            "tool_routing_correct": (
                value.get("tool_routing_correct")
                if value.get("tool_routing_correct") in (True, False)
                else None
            ),
            "reason": str(value.get("reason", ""))[:240],
            "model": settings.model,
        }
    except Exception:
        return None


def evaluate_run(
    *,
    home: Path,
    run_id: str,
    session_id: str,
    source: str,
    message: str,
    reply: str,
    provider: str,
    model: str,
    tool_calls: list[dict],
    iterations: int,
    latency_ms: int,
    ttft_ms: int | None,
    tokens_in: int,
    tokens_out: int,
    run_error: str | None = None,
) -> dict[str, Any]:
    """Persist deterministic online metrics and, when enabled, semantic ones."""
    tool_errors = sum(
        1
        for call in tool_calls
        if any(word in str(call.get("output", "")).lower() for word in ("failed", "timed out", "error"))
    )
    judge_enabled = os.getenv("PROTEAN_TRAJECTORY_JUDGE", "").lower() in {"1", "true", "yes"}
    semantic = (
        _semantic_judge(message, reply, tool_calls, provider, model, home)
        if judge_enabled and (reply or "").strip()
        else None
    )
    judge_status = "completed" if semantic else "disabled" if not judge_enabled else "unavailable"

    llm = {
        "hallucination": _status(
            None if semantic is None else not semantic["hallucination"],
            "needs LLM judge" if semantic is None else semantic["reason"],
        ),
        "tool_routing": _status(
            None if semantic is None else semantic["tool_routing_correct"],
            "needs task taxonomy / judge" if semantic is None else semantic["reason"],
        ),
    }
    record: dict[str, Any] = {
        "schema_version": SCHEMA_VERSION,
        "kind": "trajectory_evaluation",
        "evaluated_at": _now(),
        "run_id": run_id,
        "session_id": session_id,
        "source": source,
        "provider": provider,
        "model": model,
        "judge": {"status": judge_status, "result": semantic},
        "llm_quality": llm,
        "user_experience": {
            "csat": None,
        },
        "system_efficiency": {
            "tokens_in": tokens_in,
            "tokens_out": tokens_out,
            "tokens_total": tokens_in + tokens_out,
            "latency_ms": latency_ms,
            "ttft_ms": ttft_ms,
            "iterations": iterations,
            "tool_errors": tool_errors,
            "run_error": run_error,
            "error_count": tool_errors + int(bool(run_error)),
        },
    }
    _append(home / "trajectory_evals.jsonl", record)
    return record


def record_feedback(home: Path, run_id: str, rating: int, comment: str = "") -> dict[str, Any]:
    """Store a user-owned CSAT signal without rewriting immutable eval history."""
    record = {
        "kind": "csat_feedback",
        "recorded_at": _now(),
        "run_id": run_id,
        "rating": rating,
        "comment": comment[:1000],
    }
    _append(home / "trajectory_feedback.jsonl", record)
    return record


def read_jsonl(path: Path, limit: int | None = None) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    rows = []
    for line in path.read_text(encoding="utf-8").splitlines():
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return rows[-limit:] if limit else rows


def aggregate(records: list[dict[str, Any]], feedback: list[dict[str, Any]]) -> dict[str, Any]:
    """Aggregate only observable values; unknown is never silently counted as pass."""
    # Feedback belongs to a run.  Restrict it to the records being aggregated
    # so a dashboard session cannot inherit ratings from another session.
    run_ids = {row.get("run_id") for row in records}
    feedback_by_run = {row.get("run_id"): row for row in feedback if row.get("run_id") in run_ids}
    rated = [row["rating"] for row in feedback_by_run.values() if isinstance(row.get("rating"), int)]
    systems = [row.get("system_efficiency", {}) for row in records]
    ttfts = sorted(value["ttft_ms"] for value in systems if isinstance(value.get("ttft_ms"), int))
    hallucination = [
        row["llm_quality"]["hallucination"]["status"]
        for row in records
        if row.get("llm_quality", {}).get("hallucination", {}).get("status") != "unknown"
    ]
    tool_routing = [
        status
        for row in records
        if (status := row.get("llm_quality", {}).get("tool_routing", {}).get("status"))
        in {"pass", "fail"}
    ]
    attached = []
    for row in records:
        copy = dict(row)
        copy["feedback"] = feedback_by_run.get(row.get("run_id"))
        attached.append(copy)
    return {
        "coverage": {"evaluated_runs": len(records), "rated_runs": len(rated), "judge_covered_runs": len(hallucination)},
        "llm_quality": {
            "hallucination_rate": round(100 * hallucination.count("fail") / len(hallucination), 1) if hallucination else None,
            "tool_routing_accuracy": round(100 * tool_routing.count("pass") / len(tool_routing), 1) if tool_routing else None,
        },
        "user_experience": {
            "csat_avg": round(sum(rated) / len(rated), 2) if rated else None,
        },
        "system_efficiency": {
            "tokens_total": sum(value.get("tokens_total", 0) for value in systems),
            "tokens_per_run": round(sum(value.get("tokens_total", 0) for value in systems) / len(systems)) if systems else 0,
            "ttft_p50_ms": ttfts[len(ttfts) // 2] if ttfts else None,
            "ttft_p95_ms": ttfts[min(len(ttfts) - 1, int(len(ttfts) * 0.95))] if ttfts else None,
            "error_rate": round(100 * sum(value.get("error_count", 0) > 0 for value in systems) / len(systems), 1) if systems else None,
        },
        "recent": attached[-20:][::-1],
    }
