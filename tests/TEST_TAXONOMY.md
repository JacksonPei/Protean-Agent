# Evaluation Taxonomy

This directory organizes evaluations on two axes:

1. **Evaluation method**: deterministic checks or LLM-as-judge scoring.
2. **Agent component**: Agent Loop, Memory, or Integration.

The taxonomy is intentionally small. New agent components can be added as a new row, and new metrics belong to the component they measure.

| Evaluation method | Agent Loop | Memory | Integration |
|---|---|---|---|
| Deterministic | Execution correctness | Memory-path correctness | Contract correctness |
| LLM Judge | Task and response quality | Memory-use quality | Not used |

## Deterministic

### Agent Loop

Checks the execution loop from model decision through action, observation, and completion. This includes tool selection, arguments, tool results, multi-step completion, guardrails, delegation, and coding verification.

- `benchmarks/agentic_cases.jsonl`: tool-use and multi-step task cases.
- `benchmarks/coding_cases.jsonl`: delegated coding tasks verified by an executable command.
- `regression/test_tool_trigger.py`: loop behavior, tool side effects, idempotency, and iteration limits.
- `regression/test_delegate.py` and `regression/test_coding_eval.py`: delegated execution.

### Memory

Checks the memory system across its four layers:

- **Working memory**: current-session context, history window, and tool-use history.
- **Procedural memory**: skills that define repeatable task procedures.
- **Episodic memory**: complete locally persisted execution and conversation history.
- **Semantic memory**: consolidated facts, preferences, and user profile information.

This also includes retrieval gating, retrieval, context assembly, consolidation, persistence, and session recovery.

- `regression/test_working_memory.py`, `test_history_window.py`, `test_all_history.py`
- `regression/test_session_resume.py`, `test_session_rotation.py`
- Memory-related cases in `benchmarks/agentic_cases.jsonl`, such as `schedule-applies-memory`.

### Integration

Checks deterministic contracts at the boundary between the agent and its runtime environment: model/provider adapters, gateways, external services, configuration, and static assets.

- `regression/test_models.py`, `test_pinned_models.py`, `test_providers.py`
- `regression/test_apple_calendar.py`, `test_workspace.py`, `test_static_assets.py`

## LLM Judge

### Agent Loop

Scores the final user-visible outcome: whether the response addresses the task correctly, clearly, concisely, and honestly.

- `live/test_response_quality.py`: `Helpfulness`.

### Memory

Scores whether the final response correctly uses relevant retrieved memory.

- `live/test_response_quality.py`: `MemoryUse`.

## Scope

Tests for scorers, report formatting, and judge parsing validate the evaluation harness itself. They are meta-evaluations, not agent capability metrics, and are deliberately kept outside the three component categories above.
