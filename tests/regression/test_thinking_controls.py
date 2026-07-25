"""Deterministic checks for the provider-neutral thinking controls."""

from types import SimpleNamespace

from protean.config import Settings
from protean.memory.retrieval_gate import should_retrieve
from protean.runtime.session import Session


def test_loop_thinking_adds_private_reasoning_instruction(tmp_path):
    system = Session(Settings(home=tmp_path, loop_thinking=True)).build_system("Hello")
    assert "Think carefully before acting or replying." in system
    assert "Keep your reasoning private" in system


def test_gate_thinking_adds_private_reasoning_instruction():
    captured = {}

    class Client:
        class messages:
            @staticmethod
            def create(**kwargs):
                captured.update(kwargs)
                return SimpleNamespace(
                    content=[SimpleNamespace(type="text", text='{"retrieve": false, "query": "", "reason": "self-contained"}')]
                )

    assert should_retrieve(Client(), "small", "What is 2 + 2?", thinking=True)[0] is False
    assert "Reason privately if needed" in captured["messages"][0]["content"]
