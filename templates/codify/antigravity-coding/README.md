The Antigravity CLI is Google's AI coding agent for the terminal. Start it with `agy` in a project folder, and tell it what you want in plain language. It reads your code, edits files and runs commands to get there, using Google's Gemini models. Since June 2026, it's what Google offers in place of the Gemini CLI for people who sign in with a personal Google account, so if you used `gemini` before, this is where you go next.

An agent works better with a few extra tools. MCP servers are small add-ons that give it new abilities, and this template can add two: Context7, which looks up the current documentation of the libraries in your project, and Chrome DevTools, which lets the agent open the web page it just built and check that it works. It asks whether you want each one, and whether to set up Git and GitHub too.

### What it does

1. **Set up Git and GitHub**, if you asked for it, with the [@codify/github](https://codifycli.com/templates/codify/github) template: your name and email on commits, the GitHub CLI logged in through the browser and an SSH key on your GitHub account.

2. **Install Node.js and Google Chrome** if you want the Chrome DevTools server. Node.js comes from nvm with the newest LTS (long term support) version, since the server is an npm package. Chrome is installed from Homebrew on a Mac and from Google's own package on Linux.

3. **Install the Antigravity CLI** with Google's install script, which puts `agy` in `~/.local/bin` (`~` is your home folder). Codify adds that folder to your PATH in `~/.zshrc` or `~/.bashrc`.
   ```bash
   curl -fsSL https://antigravity.google/cli/install.sh | bash -s -- --dir ~/.local/bin
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
   ```

4. **Add the MCP servers you picked** to `~/.gemini/config/mcp_config.json`, the file both the CLI and the Antigravity desktop app read. Servers already in the file stay. With both picked it holds:
   ```json
   {
     "mcpServers": {
       "context7": { "serverUrl": "https://mcp.context7.com/mcp" },
       "chrome-devtools": { "command": "npx", "args": ["-y", "chrome-devtools-mcp@latest"] }
     }
   }
   ```
   Context7 runs on Context7's own servers, so it needs no install and no account. Chrome DevTools starts on your computer when the agent needs it, downloading the newest version with `npx`, and opens its own Chrome window.

When you run `agy` for the first time, it opens your browser and asks you to sign in with your Google account.

### Uninstalling

Run `codify uninstall @codify/antigravity-coding` to remove `~/.local/bin/agy` and remove the template's MCP servers from `mcp_config.json`. The template leaves your sign in, skills and the rest of `~/.gemini` alone, and it leaves the PATH line for `~/.local/bin` because other tools use it. If the template installed Node.js, Chrome or the Git setup, uninstalling removes them. Uninstalling nvm removes every Node.js version it holds, so back up global npm packages you care about first.
