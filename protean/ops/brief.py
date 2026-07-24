"""`python -m protean brief` — a morning briefing that runs through the normal
harness (so it traces and animates like any turn), composing your real calendar,
mail, and memory into a focus-first summary. Cron it for a daily greeting:

    30 7 * * *  cd ~/protean-agent && make brief

The heavy lifting lives in skills/weekly-brief/SKILL.md — this just kicks off
the turn and saves the result to the outbox.
"""

from __future__ import annotations

from datetime import UTC, datetime

from rich.console import Console

from protean.app import Protean

PROMPT = "Brief me on my week: what's on my calendar, what's in my mail that needs attention, and what I should focus on today."


def main() -> None:
    console = Console()
    protean = Protean()
    if not protean.settings.apple_tools:
        console.print(
            "[dim]Tip: set PROTEAN_APPLE_TOOLS=1 to brief from your real Calendar and Mail.[/dim]"
        )
    result = protean.respond(PROMPT, source="brief")
    console.print(result.reply)
    out = protean.settings.home / "outbox" / f"brief-{datetime.now(UTC).date().isoformat()}.txt"
    out.write_text(result.reply + "\n")
    console.print(f"[dim]saved to {out}[/dim]")


if __name__ == "__main__":
    main()
