Codex is OpenAI's AI coding agent. It runs in your terminal as the Codex CLI: you tell it in plain language what change you want to make, and it reads your code, edits files and runs commands to make that change. OpenAI also offers a Codex desktop app for Macs, which uses the same login and settings.

This template installs the Codex CLI with settings that keep it on a short leash. It asks for permission before running anything other than safe read-only commands, and it can only change files in the project you start it in. It asks one question: whether to also install the desktop app.

### What it does

1. **Install the Codex CLI** with OpenAI's install script, which puts `codex` in `~/.local/bin` (`~` is your home folder).
   ```bash
   curl -fsSL https://chatgpt.com/codex/install.sh | sh
   ```

2. **Write the settings** to `~/.codex/config.toml`. Only these keys are set, and anything else in the file stays.
   ```toml
   approval_policy = "untrusted"
   sandbox_mode = "workspace-write"
   model_reasoning_effort = "high"
   web_search = "cached"
   file_opener = "vscode"

   [history]
   persistence = "save-all"

   [shell_environment_policy]
   inherit = "core"
   ```
   In order, these mean that Codex asks you before any command that isn't a known safe read, may only write inside the project folder, thinks harder before answering, searches the web through OpenAI's cached index instead of live pages, and opens files in VS Code. It keeps your session history, and the commands it runs get `PATH` and a few basic environment variables instead of everything your terminal has set. No model is set, so Codex uses its own default, which OpenAI updates as new models come out.

3. **Add the Codex desktop app** from Homebrew if you said yes (Macs only).
   ```bash
   brew install --cask codex-app
   ```

Then run `codex` from within a project folder and sign in with your ChatGPT account on first use.

### Uninstalling

Run `codify uninstall @codify/codex-coding` to remove the `codex` program and the settings listed above from `config.toml`. Your login and the rest of `~/.codex` stay. If you installed the desktop app, it is uninstalled too.
