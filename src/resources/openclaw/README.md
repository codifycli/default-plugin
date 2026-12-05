# openclaw

[OpenClaw](https://docs.openclaw.ai) is a self-hosted gateway that connects chat apps like Slack, Discord, Telegram, WhatsApp, Signal and iMessage to AI agents. You run it on your own machine, and people talk to your agents from the apps they already use.

This resource installs OpenClaw and manages its configuration.

## How it works

Codify runs OpenClaw's installer without the onboarding wizard, then registers the gateway as a background service (launchd on macOS, a systemd user unit on Linux) and starts it.

`settings` are merged into `~/.openclaw/openclaw.json`. Known sections (`gateway`, `agents`, `channels`, `models`, `tools`, `skills`, `cron`, `browser`, `mcp`, `plugins`, `env`) are checked against OpenClaw's config schema; other top-level keys are written as they are. After a change, Codify restarts the gateway so it picks up the new config.

```json
[
  {
    "type": "openclaw",
    "settings": {
      "gateway": { "mode": "local", "port": 18789, "bind": "loopback" },
      "channels": {
        "telegram": { "botToken": "${{ secrets.user.TELEGRAM_BOT_TOKEN }}", "dmPolicy": "allowlist", "allowFrom": ["123456789"] }
      }
    }
  }
]
```

A channel starts as soon as its section exists, unless it has `"enabled": false`. Only the keys you declare are managed.

## Destroying

Destroying stops and removes the gateway service, uninstalls OpenClaw and deletes `~/.openclaw`.

## Notes

- Settings often hold bot tokens and API keys, so they're hidden in the plan. Use `${{ secrets.user.NAME }}` references to keep them out of the config file.
- See the [OpenClaw configuration reference](https://docs.openclaw.ai) for every section.
