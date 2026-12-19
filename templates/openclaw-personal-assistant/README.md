OpenClaw is an AI assistant you run on your own computer. A background program called the Gateway connects an AI model to the chat apps you already use, so you can message your assistant from your phone and it answers, looks things up or does small jobs for you on this computer.

This template sets OpenClaw up as a personal assistant you message on Telegram. It can search and browse the web, run scheduled jobs (a morning briefing, say) and load extra skills from a folder. It asks for a Telegram bot token, your Telegram user ID, where the assistant keeps its files (`~/openclaw-workspace` by default, `~` being your home folder), and whether to install Google Chrome for its browsing.

### Before you apply

Make a Telegram bot for your assistant: message [@BotFather](https://t.me/BotFather) on Telegram, send `/newbot` and copy the token it gives you. Then message [@userinfobot](https://t.me/userinfobot) to get your numeric user ID.

### What it does

1. **Installs Node.js** with nvm, a tool that installs and switches Node.js versions. OpenClaw needs Node.js 24.16 or newer in the 24 line, or 26.1 or newer. If you already installed a version that fits with nvm, Codify keeps it, and only changes your default `node` when the current one doesn't fit. Otherwise it installs the newest LTS (long-term support) release and makes it the default.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts             # only when no installed version fits
   nvm alias default lts/*       # only when your default doesn't fit
   ```

2. **Installs Google Chrome** if you said yes, with the [Web browser](https://codifycli.com/templates/codify/browser) template. The assistant browses in its own hidden Chrome window, separate from your profile. OpenClaw doesn't come with a browser, and also works with Brave, Edge or Chromium if you already have one. On Linux, Chrome only installs on 64-bit Intel or AMD Debian and Ubuntu, after `curl`.

3. **Installs OpenClaw** with its official installer, downloaded from openclaw.ai and run as is (read it first if you want to know what it does). Codify skips its setup wizard, then registers the Gateway as a background service (launchd on a Mac, a systemd user service on Linux) and starts it.
   ```bash
   curl -fsSL https://openclaw.ai/install.sh | bash -s -- --no-onboard --no-prompt
   openclaw gateway install
   openclaw gateway start
   ```

4. **Configures the assistant** in `~/.openclaw/openclaw.json` and restarts the Gateway. Other sections already in the file are left alone. With the example answers, Codify writes:
   ```json
   {
     "gateway": { "mode": "local", "port": 18789, "bind": "loopback" },
     "agents": {
       "defaults": {
         "model": "anthropic/claude-sonnet-5-5",
         "workspace": "~/openclaw-workspace",
         "maxConcurrent": 4
       }
     },
     "channels": {
       "telegram": {
         "botToken": "123456:ABC-your-token",
         "dmPolicy": "allowlist",
         "allowFrom": ["123456789"]
       }
     },
     "tools": { "allow": ["exec", "read", "write", "web_search", "browser", "skills"] },
     "skills": { "load": { "extraDirs": ["~/openclaw-skills"] } },
     "browser": { "enabled": true, "headless": true },
     "cron": { "enabled": true }
   }
   ```
   Only your Telegram account can talk to the bot (`allowlist`), and the Gateway only accepts connections from this computer (`loopback`). The tools are what the assistant may use: `exec` lets it run commands on your computer and `read` and `write` let it open and change files, with the same rights as you. Your bot token is stored in this file as plain text.

Codify doesn't give OpenClaw access to Anthropic's models, and the assistant can't answer until it has it. Once the apply is done, paste an API key from the [Anthropic Console](https://console.anthropic.com/). OpenClaw saves it with its credentials and leaves the settings above as they are. To use another provider, run OpenClaw's setup wizard (`openclaw onboard`) instead.
```bash
openclaw models auth paste-api-key --provider anthropic
```

The Gateway already runs in the background and starts at login, so there is nothing else to start. Say hi to your bot on Telegram. For a 7am briefing, ask the assistant to schedule one.

### Uninstalling

`codify uninstall @codify/openclaw-personal-assistant` stops and removes the Gateway service, uninstalls OpenClaw and deletes `~/.openclaw` with its settings, bot token and scheduled jobs. It also removes nvm along with every Node.js version and global package it installed. On a Mac it offers to remove Google Chrome too. On Linux it offers to remove `curl`, and Chrome stays installed. Your workspace folder and `~/openclaw-skills` stay. The Telegram bot still exists, so delete it with `/deletebot` in @BotFather if you don't need it.
