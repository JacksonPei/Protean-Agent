from types import SimpleNamespace

from protean.ops.trajectory_eval import (
    _semantic_judge,
    aggregate,
    evaluate_run,
    read_jsonl,
    record_feedback,
)
from tests.helpers import ScriptedClient, make_protean, response, text_block


def test_real_run_gets_separate_evaluation_and_feedback(tmp_path, monkeypatch):
    monkeypatch.delenv("PROTEAN_TRAJECTORY_JUDGE", raising=False)
    record = evaluate_run(
        home=tmp_path,
        run_id="run-1",
        session_id="session-1",
        source="test",
        message="Remember I prefer tea",
        reply="I saved that preference.",
        provider="test",
        model="test-model",
        tool_calls=[{"tool": "save_note", "output": "Saved."}],
        iterations=2,
        latency_ms=240,
        ttft_ms=80,
        tokens_in=10,
        tokens_out=12,
    )
    assert record["run_id"] == "run-1"
    assert record["llm_quality"]["hallucination"]["status"] == "unknown"
    assert "response_validity" not in record["llm_quality"]
    assert "tool_routing" in record["llm_quality"]
    assert "factual_consistency" not in record["llm_quality"]
    assert (tmp_path / "trajectory_evals.jsonl").exists()

    feedback = record_feedback(tmp_path, "run-1", 5, "Perfect")
    summary = aggregate(read_jsonl(tmp_path / "trajectory_evals.jsonl"), [feedback])
    assert summary["user_experience"]["csat_avg"] == 5
    assert "positive_csat_rate" not in summary["user_experience"]
    assert summary["system_efficiency"]["ttft_p50_ms"] == 80
    assert summary["system_efficiency"]["tokens_total"] == 22


def test_agent_turn_links_trace_chat_and_online_evaluation(tmp_path):
    gate = response([text_block('{"retrieve": false, "query": "", "reason": "test"}')])
    app = make_protean(tmp_path / "home", client=ScriptedClient([gate, response([text_block("Hello")])]))

    result = app.respond("Say hello")

    records = read_jsonl(tmp_path / "home" / "trajectory_evals.jsonl")
    trace = (tmp_path / "home" / "traces").glob("*.jsonl")
    trace_text = next(trace).read_text()
    assert result.run_id == records[0]["run_id"]
    assert result.run_id in trace_text


def test_trajectory_metrics_and_feedback_are_scoped_to_the_selected_session(tmp_path, monkeypatch):
    monkeypatch.delenv("PROTEAN_TRAJECTORY_JUDGE", raising=False)
    first = evaluate_run(
        home=tmp_path, run_id="run-a", session_id="session-a", source="dashboard",
        message="a", reply="a", provider="test", model="test", tool_calls=[],
        iterations=1, latency_ms=10, ttft_ms=5, tokens_in=1, tokens_out=2,
    )
    second = evaluate_run(
        home=tmp_path, run_id="run-b", session_id="session-b", source="dashboard",
        message="b", reply="b", provider="test", model="test", tool_calls=[],
        iterations=1, latency_ms=10, ttft_ms=5, tokens_in=3, tokens_out=4,
    )
    feedback = [record_feedback(tmp_path, "run-a", 1), record_feedback(tmp_path, "run-b", 5)]

    from protean.ops.dashboard import _trajectory_for_session

    session_b = _trajectory_for_session([first, second], "session-b")
    summary = aggregate(session_b, feedback)
    assert summary["coverage"]["evaluated_runs"] == 1
    assert summary["coverage"]["rated_runs"] == 1
    assert summary["user_experience"]["csat_avg"] == 5
    assert summary["system_efficiency"]["tokens_total"] == 7


def test_llm_judge_reuses_the_trajectory_loop_provider_and_model(tmp_path, monkeypatch):
    """The Dashboard switch must not introduce a separate hidden judge model."""
    from protean.loop import models

    captured = []
    response = SimpleNamespace(
        content=[SimpleNamespace(type="text", text='{"hallucination": false, "tool_routing_correct": true, "reason": "ok"}')]
    )
    client = SimpleNamespace(messages=SimpleNamespace(create=lambda **_: response))
    monkeypatch.setattr(models, "get_client", lambda settings: (captured.append(settings), client)[1])

    result = _semantic_judge("hello", "hi", [], "yunwu", "deepseek-v4-flash", tmp_path)
    assert result and result["model"] == "deepseek-v4-flash"
    assert captured[0].provider == "yunwu"
    assert captured[0].model == "deepseek-v4-flash"


def test_dashboard_judge_toggle_persists_locally(tmp_path, monkeypatch):
    from protean.ops.dashboard import trajectory_judge_action

    monkeypatch.chdir(tmp_path)
    (tmp_path / ".env").write_text("")
    assert trajectory_judge_action({"enabled": True}) == {"ok": True, "enabled": True}
    assert "PROTEAN_TRAJECTORY_JUDGE='1'" in (tmp_path / ".env").read_text()
    assert trajectory_judge_action({"enabled": False}) == {"ok": True, "enabled": False}
    assert "PROTEAN_TRAJECTORY_JUDGE='0'" in (tmp_path / ".env").read_text()
