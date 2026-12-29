# antigravity-cli

The [Antigravity CLI](https://antigravity.google) is Google's AI coding agent for the terminal. You run `agy` in a project folder, describe what you want in plain language, and it reads your code, edits files and runs commands to get it done, using Google's Gemini models. In June 2026 it replaced the Gemini CLI for people signing in with a personal Google account, and it shares its skills and MCP servers with the Antigravity desktop app.

This resource installs the CLI and manages two of its files: the CLI's settings and the list of MCP servers (extra tools the agent can use, like a browser or your issue tracker).

## How it works

On Linux and macOS, Codify runs Google's install script, passing it a flag to install the `agy` binary into `~/.local/bin`. Codify also adds `~/.local/bin` to your PATH in your shell's startup file, so that `agy` is found in new terminals. Manually:

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash -s -- --dir ~/.local/bin
```

Codify merges `mcpServers` into `~/.gemini/config/mcp_config.json`, which the desktop app and the CLI both read. Local servers use `command` (plus `args`, `env` and `cwd`), remote servers use `serverUrl` (plus `headers`). Remote servers must use the MCP Streamable HTTP transport. Any servers you added yourself (via `agy mcp add` or manual edits) are preserved. If `~/.gemini/antigravity-cli/mcp_config.json` exists but the new `~/.gemini/config/mcp_config.json` does not, Codify writes to the old file.

```json
{
  "type": "antigravity-cli",
  "settings": {
    "permissions": { "allow": ["read_file"] }
  },
  "mcpServers": {
    "playwright": { "command": "npx", "args": ["-y", "@playwright/mcp@latest"] },
    "github": {
      "serverUrl": "https://api.githubcopilot.com/mcp/",
      "headers": { "Authorization": "Bearer ${{ secrets.user.GITHUB_TOKEN }}" }
    }
  }
}
```

`settings` is merged into `~/.gemini/antigravity-cli/settings.json`. Declared keys replace the whole key, undeclared keys are preserved. `env` and `headers` values are treated as secrets and hidden in plans.

When you first run `agy`, it will ask you to sign in with your Google account in the browser. This resource doesn't include signing in.

## Destroying

Destroying removes `~/.local/bin/agy` and removes the declared MCP servers and settings from their files. It leaves the rest of `~/.gemini` alone, including your sign in, skills, your own MCP servers and anything else the Gemini CLI put there. It also leaves the PATH line for `~/.local/bin` alone, because other tools install there too.

## Notes

- MCP servers started with `npx` need Node.js: add [nvm](https://codifycli.com/resources/nvm) or [fnm](https://codifycli.com/resources/fnm) with the `lts` version.
- The CLI updates itself in the background. Set `AGY_CLI_DISABLE_AUTO_UPDATE=true` (with [env-var](https://codifycli.com/resources/env-var)) to stop that.
- Project instructions go in an `AGENTS.md` or `GEMINI.md` at the root of the project.
- Other coding agents Codify can install: [claude-code](https://codifycli.com/resources/claude-code), [codex](https://codifycli.com/resources/codex) and [opencode](https://codifycli.com/resources/opencode).
