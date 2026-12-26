# antigravity-cli

The [Antigravity CLI](https://antigravity.google) is Google's AI coding agent for the terminal. You run `agy` in a project folder and describe what you want in plain language, and it reads your code, edits files and runs commands to get it done, using Google's Gemini models. It replaced the Gemini CLI in June 2026 for people signing in with a personal Google account, and it shares its MCP servers and skills with the Antigravity desktop app.

This resource installs the CLI and manages two of its files: the CLI's settings and the list of MCP servers (extra tools the agent can use, like a browser or your issue tracker).

## How it works

Codify runs Google's install script on macOS and Linux and tells it to put the `agy` binary in `~/.local/bin`. Codify also adds `~/.local/bin` to your PATH in your shell's startup file, so `agy` is found in new terminals. By hand:

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash -s -- --dir ~/.local/bin
```

`mcpServers` is merged into `~/.gemini/config/mcp_config.json`, the file the CLI and the desktop app both read. A server that runs on your computer has a `command` (with `args`, `env` and `cwd`), a remote one a `serverUrl` (with `headers`). Remote servers have to speak MCP's Streamable HTTP transport. Servers you added yourself, with `agy mcp add` or by editing the file, stay. If you still have the older `~/.gemini/antigravity-cli/mcp_config.json` and no new one, Codify writes to the old file.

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

`settings` is merged into `~/.gemini/antigravity-cli/settings.json`. Each key you declare replaces that key as a whole, and keys you didn't declare stay. `env` and `headers` values are treated as secrets and hidden in plans.

The first time you run `agy`, it asks you to sign in with your Google account in the browser. Signing in isn't part of this resource.

## Destroying

Destroying deletes `~/.local/bin/agy` and takes the declared settings and MCP servers back out of their files. The rest of `~/.gemini` stays: your sign in, skills, your own MCP servers and anything the Gemini CLI left there. The PATH line for `~/.local/bin` also stays, since other tools install there too.

## Notes

- MCP servers started with `npx` need Node.js: add [nvm](https://codifycli.com/resources/nvm) or [fnm](https://codifycli.com/resources/fnm) with the `lts` version.
- The CLI updates itself in the background. Set `AGY_CLI_DISABLE_AUTO_UPDATE=true` (with [env-var](https://codifycli.com/resources/env-var)) to stop that.
- Project instructions go in an `AGENTS.md` or `GEMINI.md` at the root of the project.
- Other coding agents Codify can install: [claude-code](https://codifycli.com/resources/claude-code), [codex](https://codifycli.com/resources/codex) and [opencode](https://codifycli.com/resources/opencode).
