A Cloudflare Worker is a small program that runs on Cloudflare's servers around the world instead of a server you rent and look after. Someone visits its address, and the Worker responds. The free plan allows 100,000 requests a day and gives each Worker a `workers.dev` address, so you don't need to buy a domain.

Wrangler is a command line tool for Cloudflare Workers. Wrangler generates new projects, runs them on your computer while developing and uploads (deploys) them.

This template installs Node.js and Wrangler, logs you in to Cloudflare, creates a new Worker project and deploys it. It asks you what kind of Worker you want (an API, a basic Worker, a scheduled job, a Durable Object or a Workflow), what to name it, and where to create the project. It can also push the project to a private GitHub repo, either using your existing Git or by setting up Git first, and asks about a few extras: a code editor, an AI coding agent, a web browser and shell aliases.

### What it does

1. **Set up Git and GitHub** if you picked one of the "Set up Git" options. This runs the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template, which asks for your name and email and adds an SSH key to your GitHub account. With "Push to a new GitHub repo with my Git setup", your Git settings stay as they are. Codify only installs the GitHub CLI (`gh`) and signs it in if it isn't already, since it creates the repo.

2. **Install Node.js** with nvm, a tool that installs and switches Node.js versions. Wrangler needs Node.js 22.19 or newer. If nvm already has a version that new, Codify keeps it, and only changes the default when your current default is older. Otherwise it installs the newest LTS (long-term support) release and makes that the default.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts             # only when no installed Node.js is 22.19 or newer
   nvm alias default <version>   # only when your default is older than 22.19
   ```

3. **Install Wrangler** as a global npm package.
   ```bash
   npm install -g wrangler
   ```

4. **Log in to Cloudflare.** Your browser opens on a Cloudflare page where you allow Wrangler to use your account. If you don't have an account, you can sign up for a free one on the same page. This step is skipped when `wrangler whoami` already shows you logged in.
   ```bash
   wrangler login
   ```

5. **Create the project** in `~/projects/my-worker` (`~` is your home folder) with create-cloudflare, Cloudflare's project starter, in TypeScript. It may ask you a question or two in the terminal, like whether to start a Git repository. Say yes if you want the project on GitHub. The API option, picked by default, is a REST API built with Hono that serves its own interactive docs at `/`.
   ```bash
   cd ~/projects
   npm create cloudflare@latest -- my-worker --type=openapi --lang=ts --no-deploy --no-open
   ```
   The other kinds use `--type=hello-world` (basic), `scheduled` (cron, runs every minute until you change `triggers.crons` in `wrangler.jsonc`), `hello-world-durable-object` or `hello-world-workflows`.

6. **Deploy the Worker** with the Wrangler version the project comes with. On a brand new account, Wrangler first asks you to pick your `workers.dev` subdomain. If Cloudflare refuses because your email isn't verified yet, Codify waits while you click the link in Cloudflare's email, then tries again. This step is skipped when a Worker with that name already exists in your account. The address is printed at the end: `https://my-worker.<your-subdomain>.workers.dev`.
   ```bash
   cd ~/projects/my-worker
   npx wrangler deploy --name my-worker
   ```

7. **Push the project to a new private GitHub repo** if you chose one of the push options. This step is a script: it starts a Git repository if there isn't one, commits everything and creates the repo with the GitHub CLI. It's skipped once the project has a remote called `origin`.
   ```bash
   cd ~/projects/my-worker
   git init -b main          # only if it isn't a Git repository yet
   git add -A
   git commit -m 'Initial commit'
   gh repo create my-worker --private --source=. --remote=origin --push
   ```

8. **Install your code editor** if you picked one. VS Code and Cursor get the Prettier extension, and a setting that formats your files with it on every save (the starters come with a Prettier config).
   ```bash
   code --install-extension esbenp.prettier-vscode
   ```
   ```json
   "editor.formatOnSave": true,
   "editor.defaultFormatter": "esbenp.prettier-vscode"
   ```

9. **Install Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

10. **Install Chrome, Firefox or Brave** if you picked a browser.

11. **Add shell aliases** if you said yes: `wd` for `npx wrangler dev` (runs the Worker on your computer), `wdp` for `npx wrangler deploy` and `wt` for `npx wrangler tail` (live logs of the deployed Worker). They go in `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens.

### Uninstalling

Run `codify uninstall @codify/cloudflare-worker` to delete the Worker from your Cloudflare account (`wrangler delete my-worker`), log Wrangler out and uninstall it, and remove nvm with every Node.js version and global npm package it installed. It also removes the editor, AI agent, browser, aliases and Git and GitHub setup if you picked them. With "my Git setup" that means the GitHub CLI, so untick it if you want to keep `gh`. The project folder stays on your computer, and so does the GitHub repo.
