Artifact Keeper is an open source artifact registry: a server that stores the packages and container images your builds produce and download, like JFrog Artifactory or Sonatype Nexus. It speaks the native protocols of more than 40 package formats (npm, PyPI, Maven, Cargo, Docker images and others), scans what it stores for vulnerabilities, and is written in Rust.

This template gets your computer ready to work on Artifact Keeper itself. It downloads the code, installs Rust and the tools the backend builds with, starts its database and search engine in Docker and writes a working `.env`, so one `cargo run` starts the API. It asks where to put the code, and can also set up Git and GitHub, a code editor and an AI coding agent.

### Before you apply

You'll need about 16 GB of memory to build the backend: Artifact Keeper's own CI measures its compile at close to 15 GB. If you have less, close other apps or add swap first, or the build can slow to a crawl.

### What it does

1. **Installs the build tools.** On Linux, Codify installs the packages that Artifact Keeper's CI uses to build the backend: a C compiler, `pkg-config`, OpenSSL's headers, and protoc with the protobuf well-known types for its gRPC code. On a Mac it installs protobuf with Homebrew.
   ```bash
   sudo apt-get install -y git curl build-essential pkg-config libssl-dev protobuf-compiler libprotobuf-dev   # Linux
   brew install protobuf                                                                                       # macOS
   ```

2. **Installs Docker**, which runs Postgres and OpenSearch in containers so you don't install either on your computer. On a Mac this is Docker Desktop, which Codify opens once so its engine starts. On Linux Codify adds you to the `docker` group, which is as good as admin rights on your computer.

3. **Installs Rust** with rustup, the official installer, into `~/.rustup` and `~/.cargo` (`~` is your home folder). Artifact Keeper pins Rust 1.98.0 in its `rust-toolchain.toml`, and rustup downloads that version the first time you build.
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
   ```

4. **Downloads Artifact Keeper's code** into `~/projects/artifact-keeper`.
   ```bash
   git clone https://github.com/artifact-keeper/artifact-keeper.git ~/projects/artifact-keeper
   ```

5. **Writes `.env`**, which the backend reads when it starts. It copies `.env.local-dev`, which points at the containers below, with three changes the backend needs before it will start: a random `AK_WEBHOOK_SECRET_KEY` in place of the placeholder, full paths for the `./data/` folders (the backend refuses a relative `STORAGE_PATH`), and a `SCAN_WORKSPACE_PATH` inside the clone, since its default `/scan-workspace` isn't yours to create. It also adds `SQLX_OFFLINE=true`, so the build checks the backend's database queries against the saved copies in `.sqlx` instead of the empty database. `.env` is in `.gitignore`, and an existing one is kept.
   ```bash
   cd ~/projects/artifact-keeper
   sed -e "s|^AK_WEBHOOK_SECRET_KEY=.*|AK_WEBHOOK_SECRET_KEY=$(openssl rand -base64 32)|" \
       -e "s|=\./data/|=$PWD/data/|" .env.local-dev > .env
   printf 'SCAN_WORKSPACE_PATH=%s/data/scan-workspace\nSQLX_OFFLINE=true\n' "$PWD" >> .env
   ```

6. **Starts Postgres and OpenSearch** from `docker-compose.local-dev.yml` and waits until both are healthy. Postgres listens on port 30432 and OpenSearch on 9200. Skipped when both already answer.
   ```bash
   docker compose -f docker-compose.local-dev.yml up -d --wait postgres opensearch
   ```

7. **Installs extras** if you picked them: VS Code, Cursor or RustRover, Claude Code or Codex, and [Git with GitHub](https://codifycli.com/templates/codify/github) (your name and email on commits, the GitHub CLI and an SSH key).

Then start the backend in `~/projects/artifact-keeper` with `cargo run -p artifact-keeper-backend --bin artifact-keeper`. The package has two programs, so cargo needs to know which one to run. The first build compiles the whole backend and takes a while. It creates the database tables itself, and the API answers on http://localhost:8080 (`/health` is a quick check). Sign in as `admin` with the password the backend writes to `data/storage/admin.password` on its first start.

Before your first pull request, run `./scripts/setup-hooks.sh` once. It turns on the project's git hooks, which check formatting and run `cargo check` before you push.

### Uninstalling

`codify uninstall @github-projects/artifact-keeper` removes Rust, the toolchains, and Docker. It asks before removing apt or Homebrew packages. Uninstalling Docker removes containers and volumes, including the Postgres data. `~/projects/artifact-keeper` is not removed, so you will have to do that yourself.
