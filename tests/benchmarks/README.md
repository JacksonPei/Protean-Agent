# Fixed benchmark cases

- `agentic_cases.jsonl` is the tool-use Completion battery.
- `coding_cases.jsonl` is the coding battery; each case supplies a `verify`
  command whose exit status is the result.

These files are inputs to reproducible development benchmarks, not records of
real user interactions. Real trajectory evaluations are stored under the active
Protean home as `trajectory_evals.jsonl` and `trajectory_feedback.jsonl`.
