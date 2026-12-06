# codex

The [Codex CLI](https://developers.openai.com/codex) is OpenAI's coding agent for the terminal. You describe a change in plain language, and it reads your code, edits files and runs commands to make it. MCP servers connect it to other tools such as GitHub and databases.

This resource installs the Codex CLI and manages its global config (`~/.codex/config.toml`) and MCP servers. Part of the [Codex group](https://codifycli.com/resources/groups/codex).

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
- For settings that belong to one repository, use [codex-project](https://codifycli.com/resources/codex-project). The [codex-app](https://codifycli.com/resources/codex-app) desktop app shares this configuration.
