# codex-app

The [Codex desktop app](https://developers.openai.com/codex/app) is OpenAI's app for working with the Codex coding agent. It runs agent threads across several projects at once and lets you review their changes before you keep them.

This resource installs the app. macOS only. Part of the [Codex group](https://codifycli.com/resources/groups/codex).

## How it works

Codify installs the `codex-app` Homebrew cask. The resource has no parameters, and destroying it uninstalls the cask:

```json
[
  { "type": "codex-app", "os": ["macOS"] }
]
```

The app shares its login, configuration and MCP servers with the [Codex CLI](https://codifycli.com/resources/codex), so configure those on the `codex` resource.
