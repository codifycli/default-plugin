OpenClaw is an AI assistant you run on your own computer. A background program called the Gateway connects AI models to the chat apps you already use, and it can host several agents, each with its own job and its own set of tools.

This template sets up three coding agents you talk to from Discord or OpenClaw's web page: a PR reviewer, a test writer and a refactorer. They work on code on this computer and use the GitHub CLI to read pull requests. It asks for a Discord bot token, your Discord user ID, and the folder the agents work in (`~/openclaw-code-workspace` by default, `~` being your home folder).

### Before you apply

Create a Discord bot for the agents: in the [Discord Developer Portal](https://discord.com/developers/applications), make a new application, open its **Bot** page and copy the token. For your user ID, turn on Developer Mode in Discord's settings, then right click your name and choose **Copy User ID**.

### What it does

1. **Installs Node.js** with nvm, a tool that installs and switches Node.js versions. OpenClaw needs Node.js 24.16 or newer in the 24 line, or 26.1 or newer. If you already installed a version that fits with nvm, Codify keeps it, and only changes your default `node` when the current one doesn't fit. Otherwise it installs the newest LTS (long-term support) release and makes it the default.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts             # only when no installed version fits
   nvm alias default lts/*       # only when your default doesn't fit
   ```

2. **Installs git** on Debian and Ubuntu (`sudo apt-get install -y git`).

3. **Installs the GitHub CLI** (`gh`), GitHub's command line tool, and logs you in. Your browser opens with a one-time code to approve. On a Mac `gh` comes from Homebrew, and on Linux from GitHub's own package repository. Git commands through `gh` use HTTPS.
   ```bash
   brew install gh   # macOS
   gh auth login --web --git-protocol https
   gh config set git_protocol https
   ```

4. **Installs OpenClaw** with its official installer, downloaded from openclaw.ai and run as is (read it first if you want to know what it does). Codify skips its setup wizard, then registers the Gateway as a background service (launchd on a Mac, a systemd user service on Linux) and starts it.
   ```bash
   curl -fsSL https://openclaw.ai/install.sh | bash -s -- --no-onboard --no-prompt
   openclaw gateway install
   openclaw gateway start
   ```

5. **Sets up the agents** in `~/.openclaw/openclaw.json` and restarts the Gateway. Other sections already in the file are left alone. With the example answers, Codify writes:
   ```json
   {
     "gateway": { "mode": "local", "port": 18789, "bind": "loopback" },
     "agents": {
       "defaults": {
         "model": "anthropic/claude-sonnet-5-5",
         "workspace": "~/openclaw-code-workspace",
         "maxConcurrent": 6
       },
       "list": [
         { "id": "pr-reviewer", "name": "PR Reviewer", "skills": ["exec", "read", "github"] },
         { "id": "test-writer", "name": "Test Writer", "skills": ["exec", "read", "write"] },
         { "id": "refactorer", "name": "Refactorer", "skills": ["exec", "read", "write"] }
       ]
     },
     "channels": {
       "discord": {
         "token": "your-bot-token",
         "dmPolicy": "allowlist",
         "allowFrom": ["123456789012345678"]
       }
     },
     "tools": { "allow": ["exec", "read", "write", "web_search", "github"] },
     "skills": { "load": { "extraDirs": ["~/openclaw-skills"] } },
     "cron": { "enabled": true }
   }
   ```
   Each agent also gets a one-line description of its job (left out above). Only your Discord account can message the bot (`allowlist`), and the Gateway only accepts connections from this computer (`loopback`). The agents can run commands (`exec`) and change files (`write`) with the same rights as you, and act on GitHub as you through `gh`. Your bot token is stored in this file as plain text.

The agents can't answer until OpenClaw has access to Anthropic's models, which the template doesn't set up. OpenClaw's setup wizard (`openclaw onboard`) asks for it. After that, DM your Discord bot or open http://localhost:18789 to talk to them.

### Uninstalling

`codify uninstall @codify/openclaw-coding-automation` stops and removes the Gateway service, uninstalls OpenClaw and deletes `~/.openclaw` with its settings and bot token. It also uninstalls the GitHub CLI without logging it out (run `gh auth logout` first if you want that), and removes nvm along with every Node.js version and global package it installed. On Linux it offers to remove git. The agents' workspace folder and `~/openclaw-skills` stay, and so does the Discord bot, which you can delete in the Developer Portal.
