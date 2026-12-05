# codex-app

Installs the [Codex desktop app](https://developers.openai.com/codex/app), OpenAI's app for running and reviewing Codex agent threads across projects. macOS only.

## How it works

Codify installs the `codex-app` Homebrew cask. The resource has no parameters, and destroying it uninstalls the cask:

```json
[
  { "type": "codex-app", "os": ["macOS"] }
]
```

The app shares its login, configuration and MCP servers with the [Codex CLI](../README.md), so configure those on the `codex` resource.
