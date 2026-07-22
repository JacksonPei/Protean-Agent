# Change Log

## 2026-07-22 - Evaluation taxonomy

- Added `evals/README.md`.
- Classified the evaluation assets in `evals/` by two axes: evaluation method (`Deterministic` or `LLM Judge`) and agent architecture component (`Agent Loop`, `Memory`, or `Integration`).
- Defined Memory using four layers: working, procedural, episodic, and semantic memory.
- Kept evaluator-infrastructure tests separate as meta-evaluations.
- No existing evaluation code, datasets, runners, or application code was modified.
