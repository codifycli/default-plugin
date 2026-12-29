OpenClaw is an AI assistant that runs on your own computer. The Gateway is a background program that connects an AI model (from Anthropic, OpenAI or another provider) to chat apps you already use, like WhatsApp, Telegram, Slack or Discord, so you can message your assistant from your phone. Its settings are in `~/.openclaw/openclaw.json` (`~` is your home folder).

This template installs Node.js and OpenClaw. You can choose how it installs OpenClaw: `cli` uses OpenClaw's official installer to install the latest release, and `source` downloads OpenClaw's code and builds it, so you can make changes to OpenClaw itself. If you choose `source`, it will also ask where you want to put the code (by default, `~/projects/openclaw`).

### What it does

1. **Install a few system packages** on Debian and Ubuntu: git, curl, Python 3 and the compilers in `build-essential`, which Node.js needs to build modules written in C or C++.
   ```bash
   sudo apt-get install -y git curl build-essential python3
   ```

2. **Node.js comes next**, installed with nvm, a tool that installs and switches Node.js versions. OpenClaw needs Node.js 24.16 or newer in the 24 line, or 26.1 or newer. If you already installed a version that fits with nvm, Codify keeps it, and only changes your default `node` when the current one doesn't fit. Otherwise it installs the newest LTS (long-term support) release and makes it the default.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts             # only when no installed version fits
   nvm alias default lts/*       # only when your default doesn't fit
   ```

3. **Install OpenClaw** with its official installer, if you picked `cli`. The script is downloaded from openclaw.ai and run as is, so read it first if you'd like to know what it does. Codify skips its setup wizard, then registers the Gateway as a background service (launchd on a Mac, a systemd user service on Linux) and starts it.
   ```bash
   curl -fsSL https://openclaw.ai/install.sh | bash -s -- --no-onboard --no-prompt
   openclaw gateway install
   openclaw gateway start
   ```
   It then adds these settings to `~/.openclaw/openclaw.json` and restarts the Gateway. `loopback` means only programs on this computer can connect to it.
   ```json
   "gateway": { "mode": "local", "bind": "loopback" }
   ```

4. **If you picked `source`, build OpenClaw from its code.** Codify installs pnpm (the package manager OpenClaw uses), downloads the code and installs the exact dependency versions in its lockfile. The build is skipped when `dist` and `dist/control-ui` are already there.
   ```bash
   curl -fsSL https://get.pnpm.io/install.sh | sh -
   git clone https://github.com/openclaw/openclaw.git ~/projects/openclaw
   cd ~/projects/openclaw
   pnpm install --frozen-lockfile
   pnpm build && pnpm ui:build
   ```

Codify does not run OpenClaw's setup wizard, where you select a model provider and paste its API key. In a new terminal, run `openclaw onboard --install-daemon` (or `pnpm openclaw onboard` from the code folder), and `openclaw dashboard` to open the Control UI. Before connecting a chat app, read OpenClaw's [security guide](https://docs.openclaw.ai/gateway/security). Connecting a chat app passes messages directly to the assistant, which can act on your computer.

### Uninstalling

`codify uninstall @codify/openclaw` removes nvm and all Node.js versions and global packages installed by it. For `cli`, it also uninstalls OpenClaw, stops and removes the Gateway service, and deletes `~/.openclaw` including its settings and whatever the wizard saved there, so save anything you want to keep. For `source`, it removes pnpm, but never deletes the code folder: Codify stops the uninstall with a message asking you to delete the code folder yourself. For `cli` on Linux, it also offers to remove the system packages from step 1.
