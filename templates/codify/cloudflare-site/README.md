Cloudflare runs a large network of servers around the world, and its Workers service can host a website on it for free. Every site gets an address like `my-site.<your-subdomain>.workers.dev`, so you can put something online without buying a domain or renting a server.

You upload (deploy) a site with Wrangler, Cloudflare's command line tool. It needs Node.js, the program that runs JavaScript outside the browser.

This template installs Node.js and Wrangler, logs you in to Cloudflare and deploys a site: a new one made from a starter for the framework you pick (Astro by default, or plain HTML with "static"), or your own site from a Git URL. It asks for the site's name and where the project should live. It can also set up Git and GitHub, and asks about a code editor, an AI coding agent and a web browser.

### What it does

1. **Sets up Git and GitHub** if you said yes, by running the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email and adds an SSH key to your GitHub account.

2. **Installs Node.js** with nvm, a tool that installs and switches Node.js versions. Wrangler needs Node.js 22.19 or newer, so Codify keeps the version you already have when it's new enough. Otherwise it installs the newest LTS (long-term support) release and makes it the default.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts          # only when no installed version is 22.19 or newer
   nvm alias default lts/*    # only when your default is older than 22.19
   ```

3. **Installs Wrangler** as a global npm package.
   ```bash
   npm install -g wrangler
   ```

4. **Logs you in to Cloudflare.** Your browser opens on a page where you allow Wrangler to use your account, and you can sign up for a free account on the same page. Skipped when `wrangler whoami` already shows you logged in.
   ```bash
   wrangler login
   ```

5. **Downloads your site** if you chose "existing". Codify clones it into the project folder and installs its dependencies with the package manager its lockfile points to. The folder is named after the site unless you pick another one: `~/projects/my-site` for my-site (`~` is your home folder). HTTPS URLs work without an SSH key.
   ```bash
   git clone https://github.com/you/site.git ~/projects/my-site
   cd ~/projects/my-site && npm install
   ```

6. **Creates the new site** if you chose "new", with create-cloudflare, Cloudflare's project starter. It runs the framework's own setup, which may ask you a few questions in the terminal.
   ```bash
   cd ~/projects
   npm create cloudflare@latest -- my-site --framework=astro --platform=workers --no-deploy --no-open
   ```
   With "static" it uses `--type=hello-world-assets-only` instead: plain HTML, CSS and JavaScript with no build step.

7. **Builds and deploys the site.** Codify runs the project's `build` script, then deploys it under the name you gave. On a brand new account, Wrangler first asks you to pick your `workers.dev` subdomain. If Cloudflare refuses because your email isn't verified yet, Codify waits while you click the link in Cloudflare's email, then tries again. Skipped when a site with that name is already deployed. The address is printed at the end.
   ```bash
   cd ~/projects/my-site
   npm run build
   npx wrangler deploy --name my-site
   ```
   A Next.js app needs more, since part of it runs on the server. If yours isn't set up for Cloudflare yet, Codify sets it up with OpenNext, the adapter that turns a Next.js build into a Worker. That adds `wrangler.jsonc` and `open-next.config.ts` and changes `package.json`, so review those changes and commit them.
   ```bash
   npx @opennextjs/cloudflare migrate
   npx opennextjs-cloudflare build
   npx opennextjs-cloudflare deploy
   ```

8. **Installs your code editor** if you picked one. VS Code and Cursor get the Prettier extension and a setting that formats your files on every save.
   ```bash
   code --install-extension esbenp.prettier-vscode
   ```
   ```json
   "editor.formatOnSave": true,
   "editor.defaultFormatter": "esbenp.prettier-vscode"
   ```

9. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

10. **Installs Chrome, Firefox or Brave** if you picked a browser.

After the first deploy, ship changes yourself with `npx wrangler deploy` from the project folder.

### Uninstalling

`codify uninstall @codify/cloudflare-site` deletes the site from your Cloudflare account (`wrangler delete my-site`), logs Wrangler out and uninstalls it, and removes nvm with every Node.js version and global npm package it installed. The editor, AI agent, browser and Git and GitHub setup go too if you picked them. Your project folder stays on your computer. For a site you cloned, Codify stops with a message asking you to delete the folder yourself, since it may hold work you haven't pushed.
