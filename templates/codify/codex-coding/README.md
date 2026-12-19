Codex is OpenAI's AI coding agent. The Codex CLI runs in your terminal: you describe a change in plain language, and it reads your code, edits files and runs commands to make it. OpenAI also makes a Codex desktop app for Macs that uses the same login and settings.

This template installs the Codex CLI with settings that keep it on a short leash: it asks before running anything beyond safe read-only commands, and it can only change files in the project you start it in. It asks one question: whether to install the desktop app too.

### What it does

1. **Installs the Codex CLI** with OpenAI's install script, which puts `codex` in `~/.local/bin` (`~` is your home folder).
   ```bash
   curl -fsSL https://chatgpt.com/codex/install.sh | sh
   ```

2. **Writes its settings** to `~/.codex/config.toml`. Only these keys are set, and anything else in the file stays.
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
   In order: Codex asks you before any command that isn't a known safe read, may only write inside the project folder, thinks harder before answering, searches the web through OpenAI's cached index instead of live pages, and opens files in VS Code. It keeps your session history, and the commands it runs get `PATH` and a few basic environment variables instead of everything your terminal has set. No model is set, so Codex uses its own default, which OpenAI updates as new models come out.

3. **Installs the Codex desktop app** if you said yes (Macs only), from Homebrew.
   ```bash
   brew install --cask codex-app
   ```

Run `codex` in a project folder afterwards and sign in with your ChatGPT account the first time.

### Uninstalling

`codify uninstall @codify/codex-coding` deletes the `codex` program and removes the settings above from `config.toml`. Your login and the rest of `~/.codex` stay. If you installed the desktop app, it's uninstalled too.
