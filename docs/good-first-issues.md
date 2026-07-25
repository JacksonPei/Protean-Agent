# Good first issues (to file on GitHub after publishing)

Each of these is deliberately shaped like a first PR: one file, a clear reference
implementation to imitate, and a way to verify.

1. **Google Calendar adapter** — swap the internals of `protean/tools/calendar.py`
   behind the same tool schema (env-gated, mock stays the default). Verify: the
   deterministic eval still passes against the mock.

2. **Notion episodic adapter** — `protean/memory/episodic/notion_store.py` with the
   same `add`/`search`/`recent` interface. Reference: `SqliteEpisodeStore`.

3. **`/memory` CLI command** — in the REPL, show what Protean knows: facts, episodes,
   and unconsolidated chat count. Pure SQLite reads; great for demos.

4. **Trace pretty-printer** — `python -m protean.ops.show_trace [file]` renders a
   JSONL trace as an indented timeline in the terminal (rich). No OTel needed.

5. **Community skills** — not an issue, a standing invitation: `skills/TEMPLATE.md`.
