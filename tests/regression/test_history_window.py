"""DETERMINISTIC EVAL — working memory is a bounded sliding window.

An active conversation can accumulate history forever, and every turn can
resend the whole thing (unbounded context ->
cost/latency climb -> eventual context-limit break). Working memory must be a
fixed window; older turns live in state.db + consolidation, not the prompt."""

from __future__ import annotations

from tests.helpers import ScriptedClient, make_protean, response, text_block


def _gate_skip():
    return response([text_block('{"retrieve": false, "query": "", "reason": "t"}')])


def test_prompt_history_is_windowed(tmp_path, monkeypatch):
    monkeypatch.setenv("PROTEAN_HISTORY_TURNS", "3")  # keep only last 3 turns
    sent = []

    class Recorder(ScriptedClient):
        def _create(self, **kwargs):
            # snapshot the message count NOW — run_loop mutates the same list
            # (appends the assistant reply) after this call returns
            sent.append(list(kwargs.get("messages", [])))
            return self._script.pop(0)

    # 5 turns; each turn = gate call (skip) + one loop call
    script = []
    for _ in range(5):
        script += [_gate_skip(), response([text_block("ok")])]
    app = make_protean(tmp_path / "home", client=Recorder(script))
    for i in range(5):
        app.respond(f"message number {i}")

    # the LAST loop call's messages: at most 3 turns * 2 rows + the new user
    # message = 7, and it must NOT contain the oldest turns
    last = sent[-1]
    assert len(last) <= 3 * 2 + 1, f"window not applied: {len(last)} messages"
    text_blob = " ".join(str(m.get("content", "")) for m in last)
    assert "message number 0" not in text_blob
    assert "message number 4" in text_blob  # the newest turn is present


def test_default_window_is_generous_but_finite(tmp_path, monkeypatch):
    monkeypatch.delenv("PROTEAN_HISTORY_TURNS", raising=False)
    app = make_protean(tmp_path / "home", client=ScriptedClient([]))
    assert app.settings.history_turns == 12


def test_native_thinking_toggle_reaches_yunwu_compatible_loop_and_gate(tmp_path):
    """The dashboard setting must reach both model calls, not only the prompt."""
    sent = []

    class YunwuRecorder(ScriptedClient):
        supports_native_thinking = True

        def _create(self, **kwargs):
            sent.append(kwargs)
            return self._script.pop(0)

    client = YunwuRecorder([_gate_skip(), response([text_block("ok")])])
    app = make_protean(
        tmp_path / "home",
        client=client,
        loop_thinking=False,
        small_model_thinking=False,
    )
    app.respond("hello")

    # Gate call first; loop call second. Both explicitly disable Yunwu native
    # thinking, rather than leaving the provider default in effect.
    assert [request["thinking"] for request in sent] == [False, False]
