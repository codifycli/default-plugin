# claude-code-project

[Claude Code](https://code.claude.com) is Anthropic's AI coding assistant for the terminal. Besides its global settings, each project can have its own: a `CLAUDE.md` file with instructions about the codebase, project settings and MCP servers that the whole team shares through git.

This resource writes that configuration for one project. Your global configuration isn't changed. It needs [claude-code](https://codifycli.com/resources/claude-code). Part of the [Claude Code group](https://codifycli.com/resources/groups/claude-code).

## How it works

Everything is written under `directory`:

- `claudeMd` goes to `<directory>/.claude/CLAUDE.md`. It accepts inline text, an `https://` URL or a `codify://` dashboard file.
- `settings` are merged into `<directory>/.claude/settings.json`, with the same keys as the global settings.
- `mcpServers` are registered in `<directory>/.claude.json`.

```json
[
  { "type": "claude-code" },
  {
    "type": "claude-code-project",
    "directory": "~/projects/api",
    "claudeMd": "Run `make test` before committing. Migrations live in db/migrations.",
    "settings": {
      "permissions": { "allow": ["Bash(make test)", "Bash(make lint)"] }
    },
    "mcpServers": [
      { "name": "postgres", "type": "stdio", "command": "npx", "args": ["-y", "@modelcontextprotocol/server-postgres", "postgres://localhost/api_dev"] }
    ]
  }
]
```

Only the declared settings keys and servers are managed. Destroying the resource removes them and the `CLAUDE.md` Codify wrote.

## Notes

- If the project's `.claude/` folder is committed to git, the repository may already provide these files. Use this resource for local additions, or for projects that don't ship any.
