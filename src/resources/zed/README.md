# zed

[Zed](https://zed.dev) is an open source code editor designed to start fast and stay smooth in large projects, written in Rust and drawing on the graphics card. It includes an AI agent, Git support, a terminal and live collaboration.

This resource installs Zed and manages its extensions, its settings and the MCP servers its agent can use.

## How it works

Codify installs the `zed` cask with Homebrew on macOS. On Linux, it runs Zed's install script, which unpacks the editor into `~/.local/zed.app`, links it as `~/.local/bin/zed`, and adds that folder to your PATH. Zed updates itself on both.

```json
[
  {
    "type": "zed",
    "extensions": ["catppuccin", "toml", "dockerfile"],
    "settings": {
      "theme": "Catppuccin Mocha",
      "buffer_font_size": 14,
      "format_on_save": "on"
    },
    "mcpServers": {
      "github": {
        "url": "https://api.githubcopilot.com/mcp/",
        "headers": { "Authorization": "Bearer ${{ secrets.user.GITHUB_TOKEN }}" }
      }
    }
  }
]
```

All settings live in `~/.config/zed/settings.json`. Codify only touches the keys you specify and keeps your comments and other settings. Keys with object values, such as `theme`, are replaced as a whole.

- `extensions` are ids from [zed.dev/extensions](https://zed.dev/extensions). Zed has no install command for them, so Codify lists them under `auto_install_extensions` and Zed downloads them the next time it starts.
- `mcpServers` are written under `context_servers`. Give a local server a `command` and a remote one a `url`. Values in `env` and `headers` are hidden in the plan.

## Destroying

Codify removes the declared MCP servers, extensions and settings from `settings.json` and uninstalls Zed. It leaves the remaining files in `~/.config/zed` and Zed's data folder (language servers, conversations). On macOS, Homebrew would remove both with the app, so Codify moves them aside while it removes the app. On Linux, if Zed was installed by your distribution's package manager, Codify leaves it installed.

## Notes

- Zed needs a graphics card with Vulkan support on Linux. If it reports `NoSupportedDeviceFound`, install the Vulkan driver for your card.
- JavaScript, TypeScript, Python, Rust, Go and C work without an extension.
- Zed's agent asks you to sign in or add an API key the first time you use it.
- Settings for one project go in `.zed/settings.json` inside it.
- Alternatives: [vscode](https://codifycli.com/resources/vscode), [cursor](https://codifycli.com/resources/cursor) and [sublime-text](https://codifycli.com/resources/sublime-text).
