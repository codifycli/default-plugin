# codex

Installs the [Codex CLI](https://developers.openai.com/codex), OpenAI's coding agent for the terminal, and manages its global config and MCP servers.

## How it works

Codify runs OpenAI's installer, which puts `codex` in `~/.local/bin`. Then:

- `config` is merged into `~/.codex/config.toml`. Only the keys you declare are written. Common keys are `model`, `approval_policy`, `sandbox_mode` and `model_reasoning_effort`.
- `mcpServers` are added under `[mcp_servers]` in the same file. Each server is either `stdio` (a `command` with `args`, `env` and `cwd`) or `http` (a `url`, with `bearerTokenEnvVar` naming the environment variable that holds its token).

```json
[
  {
    "type": "codex",
    "config": {
      "approval_policy": "on-request",
      "sandbox_mode": "workspace-write"
    },
    "mcpServers": [
      { "name": "context7", "type": "stdio", "command": "npx", "args": ["-y", "@upstash/context7-mcp"] }
    ]
  }
]
```

Changing a key or a server updates it in place. Removing one removes only that key or server.

## Destroying

Destroying removes the `codex` binary and the declared config keys and servers. Your login and the rest of `~/.codex` stay.

## Notes

- Sign in by running `codex` once after the apply.
- For settings that belong to one repository, use [codex-project](codex-project/README.md). The [codex-app](codex-app/README.md) desktop app shares this configuration.
