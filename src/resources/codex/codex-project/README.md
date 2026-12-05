# codex-project

Configures the [Codex CLI](../README.md) for one project: its `AGENTS.md`, config and MCP servers. Global configuration isn't touched.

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
