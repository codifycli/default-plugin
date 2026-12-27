# claude-code

[Claude Code](https://code.claude.com) is Anthropic's AI coding assistant for the terminal. Describe what you want in plain language and it reads your code, edits files and runs commands to get it done. You can extend it with MCP servers that connect it to tools like GitHub, databases and issue trackers.

Installs Claude Code and manages its global instructions (`~/.claude/CLAUDE.md`), settings and MCP servers. Part of the [Claude Code group](https://codifycli.com/resources/groups/claude-code).

## How it works

We run the official installer, which installs `claude` to `~/.local/bin` and adds that directory to your PATH. Then we:

- Write `globalClaudeMd` to `~/.claude/CLAUDE.md`, the instructions Claude Code reads at the start of every session. It accepts inline text, an `https://` URL, or a file on the Codify dashboard (`codify://<document id>:<file name>`), so a team can share one file.
- Merge `settings` into `~/.claude/settings.json`. Only the keys you declare are written, and the rest of the file is left alone.
- Register `mcpServers` in `~/.claude.json`. Each server is either `stdio` (a `command` with `args` and `env`) or `http` (a `url` with `headers`).

```json
[
  {
    "type": "claude-code",
    "globalClaudeMd": "codify://14d1c15b-baa9-47fb-a298-a50a9d809687:CLAUDE.md",
    "settings": {
      "permissions": { "allow": ["Bash(npm run test:*)"] }
    },
    "mcpServers": [
      {
        "name": "github",
        "type": "http",
        "url": "https://api.githubcopilot.com/mcp/",
        "headers": { "Authorization": "Bearer ${{ secrets.user.GITHUB_TOKEN }}" }
      }
    ]
  }
]
```

When you change a setting or server, it is updated in place. When you remove a setting or server, only that key or server is removed.

## Destroying

Destroying removes the `claude` binary and its data in `~/.local/share/claude`, the `CLAUDE.md` Codify wrote, and the declared settings and servers. Your sessions and the rest of your configuration are preserved.

## Notes

- MCP server definitions often hold tokens, so they're hidden in the plan. Use `${{ secrets.user.NAME }}` references to keep the tokens out of the config file.
- Sign in by running `claude` once after the apply.
- For settings that belong to one repository, use [claude-code-project](https://codifycli.com/resources/claude-code-project).
