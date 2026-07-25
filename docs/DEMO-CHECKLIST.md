# Demo / filming checklist

The workflow to walk through on camera, in order. Each beat has the exact prompt, what it
proves, where to look, and whether it's been dry-run verified. Keep this updated as we test.

## Pre-flight

- [x] Provider = `anthropic` (best streaming; Gemini breaks multi-turn tool use) — Settings
- [x] Clean curated state — `python scripts/demo_seed.py --yes` (clears Loop/Tools traces + Ops eval history; keeps `usage.jsonl` spend unless you add `--reset-spend`). Refuses without `--yes` — it's destructive.
- [x] `protean dashboard` running on your own machine → `localhost:7777` in a real browser

## The beats

| # | Beat (pillar) | Say this | Watch | Verified |
|---|---|---|---|---|
| 1 | Cockpit tour (Harness) | — (click around) | Overview: stats, gate bar, clickable diagram | [x] |
| 2 | Gateways (Harness) | chat from `make run` **and** the browser | Gateway tab tags each `cli` / `dashboard` | [x] |
| 3 | The Loop + streaming | *"Schedule a tennis game with Raj this Saturday at 8am"* | reply streams; LOOP box pulses; Loop tab `iter 2` | [x] |
| 4 | Calendar read | *"What's on my calendar today?"* | `list_events` fires; answers from `state.db` | [x] |
| 5 | Retrieval gate (Memory) | *"When am I swimming with Sergey?"* then *"what's 12 × 8?"* | gate retrieve vs skip; Overview bar; Ops decisions | [x] |
| 6 | Memory self-management | *"Remember Raj prefers morning tennis"* | `save_note`; Memory ▸ Semantic + `MEMORY.md` update | [x] |
| 7 | **Multi-tool loop (money shot)** | *"Remember that I'm vegetarian, then book dinner with Sam this Thursday at 7pm"* | Loop tab shows `save_note` then `create_event` | [x] |
| 8 | Consolidation (Memory) | keep chatting past N exchanges | Memory ▸ Consolidation; a new episode + distilled facts | [x] |
| 9 | Eval / LLM-Ops (hero 2) | `make gate` in a terminal | prints `GATE OPEN`; Ops ▸ Eval history gains a row | [x] |
| 10 | Spend ledger | (just look) | Ops: all-time cost/tokens, per-day — survives resets | [x] |
| 11 | **Database tab** | click each table tab; run a query in the **SQL console** | per-table schema (indigo headers) + rows; `SELECT` returns live data (and persists) | [x] |
| 12 | Ops walkthrough | (just look) | Ops: eval-history table, per-turn gate decisions, slowest turns, inline JSONL traces | [x] |
| 13 | Markdown chat + Gateway inbox | (bonus) | replies render bold/tables/lists; Gateway = channel-tagged conversation inbox | [x] |

## Status: all 13 beats dry-run verified

Everything above works on the live dashboard. Both supported gateways (web and CLI) are proven,
along with all four pillars and both hero moments. Remaining is optional polish, not testing —
e.g. a top-to-bottom README pass as the on-camera script, and `demo_seed.py` for a clean take.

## Where the git history lives

Every feature above is a commit on `main` with a WHY-focused message — `git log --oneline` is the
changelog. Key ones: streaming, `list_events` (calendar read), permanent spend ledger +
`MEMORY.md`, source-tagged Gateway, and tool metadata.

## Reset between takes

`python scripts/demo_seed.py --yes` — clears the memory/calendar **and** the Loop/Tools traces + Ops eval
history for a clean take, and backs up the whole `.protean` first. The `usage.jsonl` spend ledger is
**kept** (it's a permanent record) unless you pass `--reset-spend`. It never deletes the db file, so a
running `protean dashboard` keeps working. Nothing else clears your data.
