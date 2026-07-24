# Change Log

## 2026-07-24 - Dashboard visual hierarchy and active-model status

- Reworked the Dashboard toward a DeepEval-inspired evaluation-studio look: black-and-white structural surfaces, a light technical grid, hard edges, and sparse high-contrast signal colors instead of broad product-style gradients.
- Rebuilt the Settings active-model summary as a prominent live configuration card that separately highlights the Provider, Loop LLM, and Gate & summarizer model.
- Split **Provider & keys** into clearly differentiated Provider, Loop, Gate, and API-key role cards, with distinct technical role markers and concise purpose text for each setting.
- Kept the selected-provider credential warning below its API-key field, now visually separated from runtime model controls.
- Replaced the black navigation rail with a light sage technical grid; the active page now uses the same black-and-signal-green relationship as the live trace panel.
- Tuned the Active agent configuration role colors to sage, warm coral, and mist blue; Loop and Gate model names now use those high-contrast colors instead of white.
- Removed the inherited inline-code surface from the Loop and Gate values so all three active-model cards render directly on the dark trace background.
- Styled the independently scrollable workspace and Chat panes with hidden-at-rest, slim contextual scrollbars; the divider handle now appears only while it is hovered or dragged.
- Unified both clauses in the active-model explanation with the same signal-green color, and moved Provider, Loop, and Gate helper text below their respective selectors.
- Made both active-model explanation clauses bold, renamed the runtime Model control to **Loop LLM**, and moved the provider catalog-status message beneath the complete three-control row.
- Hardened the Chat-switcher model picker against slow catalog-response races, disabled it while loading, and added explicit ready/success/error feedback for adding a selected model.

## 2026-07-24 - Dashboard settings clarity and visual simplification

- Removed the duplicate advanced Model catalog from Settings; the Provider-specific Loop and Gate selectors are now the sole active-model controls.
- Clarified that **Your models** only curates Chat switcher shortcuts, while **Provider & keys** configures the active Agent runtime.
- Aligned the Provider, model, and API-key controls into one visual hierarchy and moved the local-key privacy warning directly below the selected Provider's key field.
- Reworked the dashboard styling toward a restrained documentation-style layout with clear panels, borders, and controls.

## 2026-07-24 - Repository-wide Ruff CI cleanup

- Applied Ruff's safe formatting and modernization fixes across application code, scripts, and deterministic evaluations.
- Made runtime timestamps explicitly UTC, declared intentional non-raising subprocess calls, and documented agent-boundary exception handling.
- Restored the repository-wide Ruff check required by GitHub Actions.

## 2026-07-24 - Dashboard Settings model and key controls

- Reformatted the active LLM summary above **Your models** into separate Provider, Loop LLM, and Gate & summarizer lines, with a clearer explanation of the two model roles.
- Simplified **Provider & keys**: removed the BYOK label and provider-specific explanatory suffixes.
- Replaced manual model-ID fields with always-visible Loop and Gate model selectors populated from the selected provider's catalog.
- Kept catalog one-click model selection aligned with the Provider currently selected in Settings, including before it is saved.
- Changed API-key visibility so Settings displays only the key field for the currently selected provider.
- Corrected provider-specific model catalog defaults when selecting a provider other than the one currently active.
- Added regression coverage for provider-specific selector defaults and isolated the pinned-model tests from a local Yunwu API key.

## 2026-07-24 - Yunwu OpenAI-compatible DeepSeek provider

- Added the `yunwu` provider using Yunwu's OpenAI-compatible endpoint, `https://yunwu.ai/v1`.
- Added `YUNWU_API_KEY` configuration and Dashboard provider selection/catalog support.
- Set `deepseek-v4-pro` as the default agent model and `deepseek-v4-flash` as the default gate/summarizer model.
- Documented the setup in `.env.example` and `README.md`, and added an offline regression test for the endpoint, key, and model defaults.

## 2026-07-22 - Evaluation taxonomy

- Added `evals/README.md`.
- Classified the evaluation assets in `evals/` by two axes: evaluation method (`Deterministic` or `LLM Judge`) and agent architecture component (`Agent Loop`, `Memory`, or `Integration`).
- Defined Memory using four layers: working, procedural, episodic, and semantic memory.
- Kept evaluator-infrastructure tests separate as meta-evaluations.
- No existing evaluation code, datasets, runners, or application code was modified.

## 2026-07-22 - Dashboard Control Deck redesign

- Restyled the local Dashboard as a Switch-inspired Control Deck.
- Added red navigation and cyan chat Joy-Con rails, a central game-screen workspace, high-contrast status cards, and responsive mobile behavior.
- Preserved all existing Dashboard APIs, views, evaluation flows, and agent logic.
