# zed

[Zed](https://zed.dev) is an open source code editor. It's written in Rust and draws on the graphics card, so it starts fast and stays smooth in large projects. It has an AI agent, Git support, a terminal and live collaboration built in.

This resource installs Zed and manages its extensions, its settings and the MCP servers its agent can use.

## How it works

On macOS, Codify installs the `zed` cask with Homebrew. On Linux, it runs Zed's install script, which unpacks the editor into `~/.local/zed.app` and links it as `~/.local/bin/zed`, and adds that folder to your PATH. Zed updates itself on both.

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

Everything goes into `~/.config/zed/settings.json`. Codify changes only the keys you declare, and leaves your comments and other settings as they are. A key that holds an object, like `theme`, is replaced as a whole.

- `extensions` are ids from [zed.dev/extensions](https://zed.dev/extensions). Zed has no install command for them, so Codify lists them under `auto_install_extensions` and Zed downloads them the next time it starts.
- `mcpServers` are written under `context_servers`. Give a local server a `command` and a remote one a `url`. Values in `env` and `headers` are hidden in the plan.

## Destroying

The declared settings, extensions and MCP servers are taken out of `settings.json`, then Zed is uninstalled. The rest of `~/.config/zed` and Zed's data folder (conversations, language servers) stay. On macOS, Homebrew would delete both along with the app, so Codify moves them aside until it's done. On Linux, a Zed that came from your distribution's package manager is left installed.

## Notes

- Zed needs a graphics card with Vulkan support on Linux. If it reports `NoSupportedDeviceFound`, install the Vulkan driver for your card.
- JavaScript, TypeScript, Python, Rust, Go and C work without an extension.
- Zed's agent asks you to sign in or add an API key the first time you use it.
- Settings for one project go in `.zed/settings.json` inside it.
- Alternatives: [vscode](https://codifycli.com/resources/vscode), [cursor](https://codifycli.com/resources/cursor) and [sublime-text](https://codifycli.com/resources/sublime-text).
