# hermes-agent

[Hermes Agent](https://hermesagent.com) is an open source AI agent from Nous Research. You talk to it in the terminal, or via Telegram, Discord, Slack and other chat apps. It runs commands, remembers things between sessions, and learns new skills as it goes. It works with most model providers (OpenRouter, Anthropic, Nous Portal, Gemini) and with local models through Ollama or LM Studio.

Installs and manages Hermes Agent, its settings in `~/.hermes/config.yaml`, its MCP servers and the API keys in `~/.hermes/.env`.

## How it works

Codify runs the official installer (`install.sh`) with `--non-interactive --no-gateway-service`, which skips the `hermes setup` wizard and the gateway service prompt. The installer clones Hermes into `~/.hermes/hermes-agent`, installs the `hermes` command to `~/.local/bin`, adds that folder to PATH in your shell startup file, and writes a commented `~/.hermes/config.yaml`.

Then:

- `config` sets top level keys of `config.yaml`: `model`, `timezone`, `approvals`, `terminal` and any other key from the [configuration docs](https://hermesagent.com/docs/user-guide/configuration). A key you declare is replaced as a whole. With `"model": { "provider": "anthropic" }` the installer's OpenRouter `base_url` goes away too, so list every model key you need. Keys you don't declare and the comments in the file stay.
- `mcpServers` are written under `mcp_servers`, keyed by `name`. A local server has a `command` and `args`, a remote one a `url` and `headers`.
- `env` sets variables in `~/.hermes/.env`, where Hermes reads API keys and bot tokens. Other lines in the file stay.

```json
[
  {
    "type": "hermes-agent",
    "config": {
      "model": { "provider": "openrouter", "default": "anthropic/claude-opus-4.6" },
      "timezone": "Europe/London",
      "approvals": { "mode": "smart" }
    },
    "mcpServers": [
      { "name": "linear", "url": "https://mcp.linear.app/mcp" }
    ],
    "env": {
      "OPENROUTER_API_KEY": "${{ secrets.user.OPENROUTER_API_KEY }}"
    }
  }
]
```

In a new terminal, run `hermes` to start chatting.

## Destroying

The destroy command removes the `.env` variables, MCP servers and config keys you declared. Then it runs `hermes uninstall --yes`. That stops the gateway, removes the `hermes` command, its PATH line and the code. It keeps your skills, memories and sessions in `~/.hermes` for a later install. If you want to remove them too, delete that folder by hand.

## Notes

- The installer needs git: on macOS Codify installs the [Xcode Command Line Tools](https://codifycli.com/resources/xcode-tools) first, on Linux [git](https://codifycli.com/resources/git) and [curl](https://codifycli.com/resources/curl). It downloads its own Python and Node.js into `~/.hermes`.
- The `env` values and MCP server `env` and `headers` are hidden in plans. Use `${{ secrets.user.NAME }}` so keys stay out of your config file.
- Chat apps are set up with `hermes gateway setup`, which also installs the background service that keeps the bots online.
- [openclaw](https://codifycli.com/resources/openclaw) is another self-hosted agent that talks to you through chat apps.
