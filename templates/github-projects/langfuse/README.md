Langfuse is an open source platform for watching what your AI app does: every call to a language model, what went in, what came out, how long it took and what it cost. Teams use it to debug agents, track prompts and run evaluations, and all of it is on GitHub, so anyone can fix a bug or add a feature.

Running it from source takes more than most projects. Langfuse is a pnpm workspace with a web app, a background worker and parts written in Rust, and it needs four databases running next to it: Postgres, ClickHouse, Redis and MinIO. This template follows the setup in Langfuse's CONTRIBUTING.md, so `pnpm run dev` gives you Langfuse at http://localhost:3000 with a demo account to sign in with. It asks where to put the code and whether to load example data, and offers Git, an editor and an AI coding agent.

### Before you apply

Make sure you have about 15 GB of free disk space. The Docker images, the Rust toolchain and the ClickHouse binary add up. On a Mac, Docker Desktop also needs a few GB of memory for the four databases.

### What it does

1. **Installs Docker**, which runs programs in sealed-off containers. On a Mac that's Docker Desktop, and Codify opens it and waits until it's ready. On Linux, Codify first installs `git`, `curl`, `build-essential` and `pkg-config` with apt, then adds Docker's package repository, installs Docker Engine and adds you to the `docker` group. Anyone in that group can control Docker, which is as good as admin rights on the machine.
   ```bash
   open -a Docker   # macOS
   ```

2. **Installs Node.js 26 and pnpm.** If nvm already has a Node.js 26, Codify keeps it. Otherwise nvm installs the newest 26 release, and it becomes your default Node.js unless that's already a 26. Langfuse only runs with the exact pnpm release in its `package.json`, 12.23.0, so that's the one Codify installs. If you already have pnpm, Codify switches it to 12.23.0, which changes the pnpm your other projects use too.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install 26
   curl -fsSL https://get.pnpm.io/install.sh | PNPM_VERSION=12.23.0 sh -
   pnpm self-update 12.23.0   # when pnpm is already installed
   ```

3. **Installs Rust** with rustup, the official installer, into `~/.rustup` and `~/.cargo` (`~` is your home folder). Langfuse's worker loads a native addon written in Rust, and its AI gateway is a Rust program. Each one pins its own Rust version, which rustup downloads the first time it builds.
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
   ```

4. **Installs golang-migrate and ClickHouse with mise**, a version manager that downloads release binaries and puts them on your PATH. Langfuse's scripts use `migrate` to create the ClickHouse tables and the `clickhouse` program to add a few development tables. Only the programs are installed this way: the ClickHouse database itself runs in Docker. If mise isn't installed yet, Codify installs it first and turns it on in your shell.
   ```bash
   curl https://mise.run | sh
   mise use --global github:golang-migrate/migrate@latest clickhouse@latest
   ```

5. **Downloads Langfuse's code** into `~/projects/langfuse`.
   ```bash
   git clone https://github.com/langfuse/langfuse.git ~/projects/langfuse
   ```

6. **Creates the settings file** `.env` from Langfuse's development example, which already points at the local databases. Skipped if you already have a `.env`.
   ```bash
   cd ~/projects/langfuse
   cp .env.dev.example .env
   ```

7. **Starts the databases** with Langfuse's own Docker Compose file and waits until each one reports healthy and ClickHouse and MinIO answer on their ports. They only listen on your own computer (127.0.0.1), so other machines on your network can't reach them. On Linux it runs through `sg docker`, because Docker only lets you in without `sudo` after you log in again, and `sg` uses your new `docker` group right away. Skipped when ClickHouse and MinIO are already answering.
   ```bash
   docker compose -f docker-compose.dev.yml up -d --wait
   sg docker -c 'docker compose -f docker-compose.dev.yml up -d --wait'   # Linux, before you log in again
   ```

8. **Installs the dependencies** exactly as the lockfile lists them. This runs again when the lockfile changes.
   ```bash
   pnpm install --frozen-lockfile
   ```

9. **Builds the shared packages** the web app imports, like `@langfuse/shared`. `pnpm run dev` starts everything at once, and on a fresh clone the web app would look for their compiled code before it exists. Skipped once `packages/shared/dist` is there.
   ```bash
   pnpm exec turbo run build --filter='web^...'
   ```

10. **Creates the databases.** These are the steps of Langfuse's `pnpm run dx-f` script, minus starting the dev server. Prisma runs the Postgres migrations and adds the demo user and project, then the ClickHouse migrations run. Both databases are wiped first, so Codify leaves a marker file in `.git` and never runs this again on the same clone.
   ```bash
   pnpm --filter=shared run db:reset -f
   SKIP_CONFIRM=1 pnpm --filter=shared run ch:reset
   ```

11. **Loads example data**, if you said yes, so the demo project opens with traces, prompts and scores in it. This also only runs once.
    ```bash
    pnpm --filter=shared run db:seed:examples
    ```

12. **Installs extras** if you picked them: VS Code, Cursor or WebStorm, Claude Code or Codex, and [Git with GitHub](https://codifycli.com/templates/codify/github) (your name and email on commits, the GitHub CLI and an SSH key).

Then run `pnpm run dev` in the project folder, open http://localhost:3000 and sign in as `demo@langfuse.com` with the password `password`. The first start compiles the Rust parts, so it takes a few minutes. After a reboot, start the databases again with `pnpm run infra:dev:up`.

### Uninstalling

`codify uninstall @github-projects/langfuse` uninstalls Docker, and the Langfuse databases go with it. It also removes nvm with every Node.js version it installed, pnpm, Rust with all its toolchains, and the golang-migrate and ClickHouse programs, and on Linux offers to remove the apt packages. The steps that ran commands can't be undone, and the `~/projects/langfuse` folder is never deleted, so remove it yourself when you're done with it.
