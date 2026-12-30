# cursor

[Cursor](https://cursor.com) is a code editor with AI built in. It's based on VS Code, so it runs the same extensions and keybindings, and it adds a chat and an agent that can write and change code across your project.

This resource installs Cursor and manages its extensions, settings and MCP servers.

## How it works

On macOS, Cursor is installed with the `cursor` Homebrew cask. Cursor has been renamed Grok Build, so the cask now installs `Grok Build.app`. Codify treats either app as Cursor, and its settings and extensions stay in the same place. On Linux, Codify adds Cursor's package repository on apt- and dnf-based systems, or downloads the AppImage to `~/.local/bin` elsewhere, Arch included (there it also installs `fuse2`, which AppImages need). On Windows, Codify installs it with winget (`Anysphere.Cursor`) into `%LOCALAPPDATA%\Programs\cursor`, and `directory` isn't used.

- `extensions` are installed by ID, the same IDs VS Code uses. Cursor installs them from the [Open VSX Registry](https://open-vsx.org), which has most popular VS Code extensions. Removing an extension from the list uninstalls it.
- `settings` are merged into Cursor's user `settings.json` (`%APPDATA%\Cursor\User\settings.json` on Windows). Only the keys you declare are written.
- `mcpServers` are written to `~/.cursor/mcp.json` (`%USERPROFILE%\.cursor\mcp.json` on Windows), keyed by server name. Each server has either a `command` (with `args` and `env`) or a `url`.

```json
[
  {
    "type": "cursor",
    "extensions": ["esbenp.prettier-vscode", "dbaeumer.vscode-eslint"],
    "settings": { "editor.formatOnSave": true },
    "mcpServers": {
      "postgres": {
        "command": "npx",
        "args": ["-y", "@modelcontextprotocol/server-postgres", "postgres://localhost/dev"]
      },
      "linear": { "url": "https://mcp.linear.app/sse" }
    }
  }
]
```

Destroying the resource uninstalls Cursor (with `winget uninstall` on Windows).

## Notes

- On Windows with WSL, a resource that also runs on Linux goes to WSL unless you give it a target. Add `"target": "windows"` to install Cursor on Windows itself.
- MCP server definitions often hold tokens, so they're hidden in the plan. Use `${{ secrets.user.NAME }}` references to keep tokens out of the config file.
