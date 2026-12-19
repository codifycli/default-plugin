OpenClaw is an AI assistant you run on your own computer. A background program called the Gateway connects an AI model (from Anthropic, OpenAI or another provider) to the chat apps you already use, like Telegram, Discord, Slack or WhatsApp, so you can message your assistant from your phone. Its settings live in `~/.openclaw/openclaw.json` (`~` is your home folder).

This template installs Node.js and OpenClaw. It asks how you want it: `cli` installs the latest release with OpenClaw's official installer, and `source` downloads OpenClaw's code and builds it, for people who want to change OpenClaw itself. For `source` it also asks where to put the code (`~/projects/openclaw` by default).

### What it does

1. **Installs a few system packages** on Debian and Ubuntu: git, curl, Python 3 and the compilers in `build-essential`, which Node.js needs to build modules written in C or C++.
   ```bash
   sudo apt-get install -y git curl build-essential python3
   ```

2. **Installs Node.js** with nvm, a tool that installs and switches Node.js versions. OpenClaw needs Node.js 24.16 or newer in the 24 line, or 26.1 or newer. If you already installed a version that fits with nvm, Codify keeps it, and only changes your default `node` when the current one doesn't fit. Otherwise it installs the newest LTS (long-term support) release and makes it the default.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts             # only when no installed version fits
   nvm alias default lts/*       # only when your default doesn't fit
   ```

3. **Installs OpenClaw** with its official installer, if you picked `cli`. The script is downloaded from openclaw.ai and run as is, so read it first if you'd like to know what it does. Codify skips its setup wizard, then registers the Gateway as a background service (launchd on a Mac, a systemd user service on Linux) and starts it.
   ```bash
   curl -fsSL https://openclaw.ai/install.sh | bash -s -- --no-onboard --no-prompt
   openclaw gateway install
   openclaw gateway start
   ```
   It then adds these settings to `~/.openclaw/openclaw.json` and restarts the Gateway. `loopback` means only programs on this computer can connect to it.
   ```json
   "gateway": { "mode": "local", "bind": "loopback" }
   ```

4. **Builds OpenClaw from its code**, if you picked `source`. Codify installs pnpm (the package manager OpenClaw uses), downloads the code and installs the exact dependency versions in its lockfile. The build is skipped when `dist` and `dist/control-ui` are already there.
   ```bash
   curl -fsSL https://get.pnpm.io/install.sh | sh -
   git clone https://github.com/openclaw/openclaw.git ~/projects/openclaw
   cd ~/projects/openclaw
   pnpm install --frozen-lockfile
   pnpm build && pnpm ui:build
   ```

Codify doesn't run OpenClaw's setup wizard, where you choose a model provider and paste its API key. Open a new terminal and run `openclaw onboard --install-daemon` (or `pnpm openclaw onboard` from the code folder), then `openclaw dashboard` to open the Control UI. Read OpenClaw's [security guide](https://docs.openclaw.ai/gateway/security) before you connect a chat app: the assistant can act on your computer, and a connected chat app passes messages straight to it.

### Uninstalling

`codify uninstall @codify/openclaw` removes nvm along with every Node.js version and global package it installed. For `cli` it also stops and removes the Gateway service, uninstalls OpenClaw and deletes `~/.openclaw`, which holds its settings and what the wizard saved there, so copy out anything you want to keep. For `source` it removes pnpm, but Codify never deletes the code folder: the uninstall stops with a message asking you to delete it yourself. With `cli` on Linux, it also offers to remove the system packages from step 1.
