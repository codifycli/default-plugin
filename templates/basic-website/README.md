Get your own website running and online in one go. This template installs everything your site needs to run on your computer, sets it up from a pre-made starter, and can put it online for free.

Hosting is free on Cloudflare, Vercel, Netlify or GitHub Pages, and you don't need to buy a domain. Codify installs the host's command line tool, logs you in and deploys your site, so you finish with a link you can share. Apply the template again later to put your changes online.

You pick the kind of site: a portfolio, resume, blog, docs site or landing page, each from a popular open source starter. You can also start from an empty Next.js or React app, or set up a site you already have in a Git repository. Git and GitHub, a code editor, an AI coding agent and a web browser are optional extras.

### What it does

1. **Sets up Git and GitHub** if you said yes, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email and adds an SSH key to your GitHub account, which you need to clone a private repository over SSH.

2. **Installs Node.js** with nvm (Node Version Manager), which keeps Node.js in `~/.nvm` (`~` is your home folder). If nvm already has Node.js 22.23 or newer, Codify keeps it. Otherwise it installs the newest LTS (long-term support) release. Your default version only changes when it's older than 22.23 (or not set): then the newest version you have that's 22.23 or newer becomes the default. 22.23 is the highest minimum among the tools here: Wrangler, the Netlify CLI, the Vercel CLI and the AstroPaper blog starter.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts                          # only when nothing installed is 22.23 or newer
   nvm alias default <newest 22.23+ version>  # only when your default is older than 22.23
   ```
   The resume and blog starters use pnpm, so it's installed for those (`curl -fsSL https://get.pnpm.io/install.sh | sh -`). The docs starter gets Mintlify's command line tool instead (`npm install --global mint`), which previews the docs with `mint dev`.

3. **Gets your site** into the folder you picked (`~/projects/my-website` by default). A starter is cloned from GitHub over HTTPS, so no SSH key is needed:

   | Site | Starter | Built with |
   |---|---|---|
   | portfolio | [RyanFitzgerald/devportfolio](https://github.com/RyanFitzgerald/devportfolio) | Astro |
   | resume | [BartoszJarocki/cv](https://github.com/BartoszJarocki/cv) | Next.js |
   | blog | [satnaing/astro-paper](https://github.com/satnaing/astro-paper) | Astro |
   | docs | [mintlify/starter](https://github.com/mintlify/starter) | Mintlify |
   | landing-page | [onwidget/astrowind](https://github.com/onwidget/astrowind) | Astro and Tailwind |

   ```bash
   git clone https://github.com/RyanFitzgerald/devportfolio.git ~/projects/my-website
   ```
   The empty apps come from each framework's own generator instead, with its questions answered for you. Next.js gets TypeScript, Tailwind CSS, ESLint and the App Router. Nothing happens if the folder already exists.
   ```bash
   npx --yes create-next-app@latest my-website --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-npm --skip-install --disable-git --yes
   npx --yes create-vite@latest my-website --no-interactive --template react-ts --no-immediate   # empty-react
   ```
   For your own site, Codify clones the address you gave.

4. **Installs the site's packages** with the package manager its lockfile points to (npm, pnpm, yarn or bun). The docs starter has nothing to install.
   ```bash
   cd ~/projects/my-website && npm install
   ```

5. **Updates Next.js in the resume starter.** The starter pins a Next.js release with known security problems, which can stop the first build. Codify moves it to 16.5.1 in the project's `package.json` and `pnpm-lock.yaml`, and skips this once the starter ships 16.5.1 or newer.
   ```bash
   cd ~/projects/my-website && pnpm add next@^16.5.1
   ```

6. **Installs your host's command line tool and logs you in**, unless you picked None or a docs site (Mintlify hosts those itself). Your browser opens to log in, and you can sign up for a free account on the same page.
   ```bash
   npm install -g wrangler && wrangler login          # Cloudflare
   npm install -g vercel && vercel login              # Vercel
   npm install -g netlify-cli && netlify login        # Netlify
   ```
   For GitHub Pages it's the GitHub CLI (`gh auth login --web`), unless the Git and GitHub step already set it up.

7. **Puts the site online** if you answered yes to deploying it now. Codify builds it and uploads it, and the address is printed at the end. Apply the template again with the same answer whenever you want your latest changes online.
   - **Cloudflare** serves it at `https://<site name>.<your subdomain>.workers.dev`. A new account picks its subdomain during the first deploy and has to verify its email first. If Cloudflare stops for that, Codify waits for you to click the link and press a key. Astro and React sites upload their `dist` folder. Next.js sites are first converted with the OpenNext adapter, which adds `wrangler.jsonc` and `open-next.config.ts` to your project and deploy scripts to `package.json`.
     ```bash
     npm run build
     wrangler deploy --name my-website --assets ./dist
     ```
   - **Vercel** builds the site on its own servers and serves it at `https://<site name>.vercel.app`. A `.vercel` folder links your project to it.
     ```bash
     vercel project create my-website
     vercel link --yes --project my-website
     vercel deploy --prod --yes
     ```
   - **Netlify** builds on your computer and serves it at `https://<site name>.netlify.app`. Netlify names are shared by everyone, so pick a unique one.
     ```bash
     netlify sites:create --name my-website
     netlify deploy --prod --site my-website --dir dist
     ```
   - **GitHub Pages** creates a public repository named `<your-login>.github.io` if you don't have one, force pushes the built `dist` folder to its `gh-pages` branch and points Pages at that branch. The site appears at `https://<your-login>.github.io` about a minute later. If you already publish a site from that repository, this replaces it, and the plan warns you before anything happens. Next.js sites can't run on Pages, so they're set up locally but not deployed.

8. **Installs your code editor**, if you picked VS Code or Cursor, with the Prettier and Astro extensions and format on save.
   ```bash
   code --install-extension esbenp.prettier-vscode
   code --install-extension astro-build.astro-vscode
   ```

9. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal and edit your code when you ask, which helps a lot when you're changing a starter you didn't write. The official installers put the command in `~/.local/bin`.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

10. **Installs Chrome, Firefox or Brave** if you picked a browser.

### Uninstalling

`codify uninstall @codify/basic-website` takes your site offline if you deployed it: it deletes the Worker on Cloudflare, or the project and all its deployments on Vercel, or the site on Netlify, or turns Pages off on GitHub (the repository stays). It logs out of the host and uninstalls its tool, and removes Node.js with nvm (every version and global package in `~/.nvm`), pnpm, the Mintlify CLI and whatever extras you picked. Your project folder is never deleted (for a cloned site, Codify reports an error so you can delete the folder yourself), and the Next.js update in the resume starter stays.
