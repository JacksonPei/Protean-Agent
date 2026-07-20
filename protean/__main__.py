"""Entrypoints — installed as the `protean-agent` command (and `python -m protean`):

  protean-agent                       chat in the terminal (default)
  protean-agent dashboard             the browser cockpit → localhost:7777 (+ Telegram if configured)
  protean-agent voice                 talk to it (needs the [voice] extra)
  protean-agent telegram              phone → laptop (needs TELEGRAM_BOT_TOKEN)
  protean-agent brief                 morning briefing (calendar + mail + memory)
  protean-agent skill install <url>   install a community skill
"""

from __future__ import annotations

import sys


def main() -> None:
    args = sys.argv[1:]
    if not args:
        from protean.gateway.cli import main as cli_main

        cli_main()
    elif args[0] == "dashboard":
        from protean.ops.dashboard import main as dash_main

        dash_main()
    elif args[0] == "voice":
        from protean.gateway.voice import main as voice_main

        voice_main()
    elif args[0] == "telegram":
        from protean.gateway.telegram import main as tg_main

        tg_main()
    elif args[0] == "brief":
        from protean.ops.brief import main as brief_main

        brief_main()
    elif args[0] == "skill" and len(args) >= 3 and args[1] == "install":
        from protean.memory.procedural.installer import install

        install(args[2])
    else:
        print(__doc__)
        sys.exit(1)


if __name__ == "__main__":
    main()
