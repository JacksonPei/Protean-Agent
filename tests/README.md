# Tests and benchmarks

`tests/` contains development-time quality checks. It is intentionally separate
from `protean/ops/trajectory_eval.py`, which evaluates real completed runs.

- `regression/`: offline, deterministic unit and integration checks.
- `live/`: optional real-model and LLM-as-judge checks; these require an API key.
- `benchmarks/`: fixed, versioned task cases shared by the shootout and the
  dashboard's deterministic Completion score.

Run `make eval` for offline regression checks, `make eval-judge` for the live
judge checks, and `make shootout RUNS="provider:model"` for a benchmark run.
