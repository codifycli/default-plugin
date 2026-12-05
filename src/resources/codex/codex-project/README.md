# codex-project

The [Codex CLI](https://developers.openai.com/codex) is OpenAI's coding agent. Besides its global settings, each project can have its own: an `AGENTS.md` file with instructions about the codebase, a project config and MCP servers.

This resource writes that configuration for one project. Your global configuration isn't changed. It needs [codex](https://codifycli.com/resources/codex). Part of the [Codex group](https://codifycli.com/resources/groups/codex).

## How it works

- `agentsMd` is written to `<directory>/AGENTS.md`, the instructions Codex reads for the project. It accepts inline text, an `https://` URL or a `codify://` dashboard file.
- `config` is merged into `<directory>/.codex/config.toml`, with the same keys as the global config.
- `mcpServers` are added under `[mcp_servers]` in that file.

```json
[
  { "type": "codex" },
  {
    "type": "codex-project",
    "directory": "~/projects/api",
    "agentsMd": "Run `make test` before finishing a task. Never edit files in vendor/.",
    "config": { "sandbox_mode": "workspace-write" }
  }
]
```

Only the declared keys and servers are managed. Destroying the resource removes them and the `AGENTS.md` Codify wrote.

## Notes

- Codex also reads `AGENTS.md` files in subfolders, from the project root down to the current directory. This resource only writes the one at the root.
