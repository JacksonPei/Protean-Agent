"""Live fixed-case benchmark checks, kept out of the offline regression suite."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from tests.helpers import HAS_KEY, make_protean

DATASET = [
    json.loads(line)
    for line in (
        Path(__file__).resolve().parents[1] / "benchmarks" / "agentic_cases.jsonl"
    ).read_text().splitlines()
    if line.strip()
]


@pytest.mark.skipif(not HAS_KEY, reason="live benchmark needs the active provider's API key")
@pytest.mark.parametrize("case", DATASET, ids=[case["id"] for case in DATASET])
def test_agentic_case(case, tmp_path):
    app = make_protean(tmp_path / "home")
    if "setup_fact" in case:
        app.memory.facts.add(case["setup_fact"]["subject"], case["setup_fact"]["content"])
    result = app.respond(case["input"])
    fired = [call["tool"] for call in result.tool_calls]
    if case["expect_tool"] is None:
        assert fired == [], f"expected no tools, model called {fired}"
        return
    assert case["expect_tool"] in fired, f"expected {case['expect_tool']}, model called {fired}"
    args = next(call["args"] for call in result.tool_calls if call["tool"] == case["expect_tool"])
    for key, needle in case.get("expect_in_args", {}).items():
        assert needle.lower() in str(args.get(key, "")).lower(), (
            f"expected '{needle}' in args[{key}], got: {args.get(key)}"
        )
    assert len(fired) >= case.get("expect_min_tool_calls", 0)
