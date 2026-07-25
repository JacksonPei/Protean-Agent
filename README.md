# Protean-Agent

Protean-Agent is a local-first personal AI agent whose state is yours to inspect.
Instead of hiding conversations, memories, tool outcomes, and observability data
behind a hosted service, it keeps the default runtime on your machine: one SQLite
database, readable Markdown and calendar files, and append-only JSONL records.

It is built around five practical capabilities:

- **Local data ownership.** Conversations, durable facts, dated episodes, calendar
  artifacts, traces, and evaluation records are written under `.protean/`. SQLite
  with FTS5 is the default semantic-memory store; Supabase/pgvector is an optional
  upgrade, not a requirement.
- **Structured memory.** Working memory combines the current conversation with
  relevant semantic facts, episodic summaries, and reusable procedural skills.
  A retrieval gate avoids injecting memory when it is not needed, while batched
  consolidation turns raw chat history into durable, searchable context.
- **Useful, inspectable tools.** The agent can create and read calendar events,
  save notes, manage memory, update its persona, and create skills. Apple
  integrations, MCP servers, and experimental delegation are explicit opt-ins.
- **An operational dashboard.** The local dashboard lets you chat with the same
  agent as the CLI, switch providers and models, inspect and edit memory and
  skills, review available tools and their results, browse sessions, inspect the
  underlying database, and query it through a read-only SQL console.
- **Visual evidence and continuous evaluation.** Each turn exposes its retrieval
  decision, LLM calls, tool receipts, latency, token use, and cost. The dashboard
  visualizes this data alongside trace history and user feedback; deterministic
  regressions, optional LLM judges, model comparisons, and post-run trajectory
  evaluation provide complementary quality signals.

## Architecture

![Protean-Agent architecture](pics/Architecture.png)
### Execution flow

A request arrives through the CLI or local dashboard, which initializes the
local store, memory, and enabled tools. The retrieval gate adds relevant facts,
episodes, and skills only when needed; the runtime then combines this context
with recent conversation history and sends it to the model. The agent calls
tools as required until it can respond, after which the exchange, memory updates,
traces, and evaluation metrics are saved locally and shown in the dashboard.

## Quick start

```bash
git clone https://github.com/JacksonPei/Protean-Agent.git
cd Protean-Agent
uv venv
uv pip install -e .
cp .env.example .env
# Set one provider API key in .env, then:
uv run protean-agent
```

Open the local dashboard with:

```bash
uv run protean-agent dashboard
```

The dashboard listens on `127.0.0.1:7777`. It uses the same local process and
conversation state as the CLI.

## Configuration and local data

Configuration uses `PROTEAN_*` environment variables. By default,
Protean-Agent stores its state in `.protean/`:

```text
.protean/
  state.db                  # SQLite facts, episodes, chat log, and calendar events
  MEMORY.md                 # human-readable memory mirror
  SOUL.md                   # editable persona and behavioral instructions
  calendar.ics              # locally created calendar events
  traces/                   # JSONL turn traces
  trajectory_evals.jsonl    # post-run quality and efficiency measurements
  trajectory_feedback.jsonl # user ratings and comments
  outbox/                   # artifacts produced by optional tools
```

The core supports Anthropic directly and OpenAI-compatible providers through one
adapter. Apple integrations, tracing exports, MCP, Supabase, and experimental
tools are opt-in extras.
