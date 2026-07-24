# Protean-Agent

Protean-Agent is a transparent, local-first personal AI agent. Its core is intentionally
small: a gateway, a tool-using agent loop, durable memory, and built-in evaluation.

- **Local-first:** state, traces, calendar artifacts, and drafted messages stay on your machine.
- **Memory-aware:** semantic facts, dated episodes, and reusable procedural skills are retrieved
  only when they help.
- **Tool-using:** the model can schedule events, save facts, draft messages, search the web, and
  connect to opt-in MCP servers.
- **Inspectable:** every turn can be traced to JSONL and displayed in the local dashboard.

## Architecture

```text
Gateway (CLI / dashboard / Telegram / voice)
  -> working memory (persona + history + relevant memory + skills)
  -> LLM <-> tools loop
  -> reply, trace, chat log, and memory consolidation
```

The retrieval gate first decides whether a message needs personal memory. If it does, relevant
facts and episodes are added to the working memory. The agent loop then calls the LLM and any
requested tools until it has a final reply or reaches its iteration limit.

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

The dashboard listens on `127.0.0.1:7777`. It uses the same local process and the same
conversation state as the CLI.

## Configuration and local data

Configuration uses `PROTEAN_*` environment variables. By default, Protean-Agent stores its
state in `.protean/`:

```text
.protean/
  state.db         # SQLite facts, episodes, chat log, and calendar events
  MEMORY.md        # human-readable memory mirror
  calendar.ics     # locally created calendar events
  outbox/          # message drafts; nothing is sent automatically
  traces/          # JSONL turn traces
```

The core supports Anthropic directly and OpenAI-compatible providers through one adapter.
Telegram, voice, Apple integrations, tracing, MCP, and Supabase are opt-in extras.

### Yunwu (DeepSeek)

Yunwu is available as the `yunwu` OpenAI-compatible provider. Add your key to
`.env` and select it with `PROTEAN_PROVIDER=yunwu`; its default agent and
lightweight models are `deepseek-v4-pro` and `deepseek-v4-flash`, respectively.

```dotenv
PROTEAN_PROVIDER=yunwu
YUNWU_API_KEY=your-yunwu-api-key
```

The built-in endpoint is `https://yunwu.ai/v1`. You can override either model
with `PROTEAN_MODEL` or `PROTEAN_SMALL_MODEL` if your Yunwu account exposes a
different DeepSeek model.

## Development

```bash
make eval          # deterministic behavior checks
make eval-judge    # optional LLM-as-judge suite
make gate          # release gate
```

## License

MIT. See [LICENSE](LICENSE) for the required license and copyright notice.
