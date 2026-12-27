Go is a Google programming language that is popular for backends: web servers, APIs and the tools around them. Go programs compile into a single file that runs on its own, and Go has its own commands to build, test and format code.

Most Go backends need a few tools beyond Go itself, such as a linter to catch mistakes and a database manager. This template uses goenv, a version manager, to install Go so that you can have multiple versions side by side. It also uses Go's own `go install` command to install the tools.

This template installs Go and its tools, and asks about installing a few optional extras: Git and GitHub, a code editor, an AI coding agent, a web browser, shell aliases, local databases and downloading an existing project.

### What it does

1. **Installs build tools on Linux.** On Debian and Ubuntu that's `curl` and `build-essential`. sqlc needs a C compiler to build.
   ```bash
   sudo apt-get install -y curl build-essential
   ```

2. **Sets up Git and GitHub** if you said yes, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email and adds an SSH key to your GitHub account.

3. **Installs goenv and Go.** If goenv already has Go 1.21 or newer, Codify keeps it and only changes the default when your current default is older. From 1.21 on, Go downloads the newer toolchain a tool asks for by itself, so older versions can't build some of the tools below. Otherwise Codify installs the newest Go release and makes it the default. On a Mac goenv comes from Homebrew. On Linux it's cloned into `~/.goenv` (`~` is your home folder). Either way the lines that load it go in `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens. Later applies keep your Go and don't upgrade it when a new release comes out.
   ```bash
   brew install goenv                                         # Mac
   git clone https://github.com/go-nv/goenv.git ~/.goenv      # Linux
   goenv install <version>   # the newest release, only when no Go 1.21 or newer is installed
   goenv global <version>    # only when your default is older than 1.21
   ```

4. **Installs the Go tools** with `go install`:
   - gopls, the language server your editor uses for autocomplete and go to definition
   - Delve (`dlv`), the debugger
   - golangci-lint, which runs many linters at once
   - air, which rebuilds and restarts your server whenever you save
   - sqlc, which writes Go code from your SQL queries
   - migrate, which applies database migrations (built for PostgreSQL, MySQL and SQLite)
   - gonew, which starts a project from a template
   ```bash
   go install golang.org/x/tools/gopls@latest
   go install github.com/go-delve/delve/cmd/dlv@latest
   go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@latest
   go install github.com/air-verse/air@latest
   go install github.com/sqlc-dev/sqlc/cmd/sqlc@latest
   go install -tags 'postgres,mysql,sqlite3' github.com/golang-migrate/migrate/v4/cmd/migrate@latest
   go install golang.org/x/tools/cmd/gonew@latest
   goenv rehash
   ```
   goenv keeps these programs in `~/go/<version>/bin`, a folder your terminal doesn't search. `goenv rehash` makes a small launcher for each one in `~/.goenv/shims`, which goenv's lines in your startup file put on your PATH. Codify skips it once every tool is found.

5. **Starts local databases** if you said yes. The [Local databases in Docker](https://codifycli.com/templates/codify/dev-databases) template installs Docker, asks which databases you want (PostgreSQL, MySQL, Redis, MongoDB or Mailpit) and a password, and runs each one in its own container that only this computer can reach. That gives sqlc and migrate something to talk to.

6. **Installs your code editor**, if you picked one. VS Code and Cursor get the official Go extension, set to use gopls and golangci-lint, format on save and sort imports. GoLand, JetBrains' Go editor, is installed with its defaults.
   ```bash
   code --install-extension golang.go
   ```
   ```json
   "go.lintTool": "golangci-lint-v2",
   "go.useLanguageServer": true,
   "editor.formatOnSave": true,
   "[go]": { "editor.codeActionsOnSave": { "source.organizeImports": "explicit" } }
   ```

7. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you. The official installers put the command in `~/.local/bin`.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

8. **Installs Chrome, Firefox or Brave** if you picked a browser.

9. **Adds shell aliases** if you said yes. They go in `~/.zshrc` or `~/.bashrc`:
   ```bash
   alias gor='go run .'
   alias got='go test ./...'
   alias gob='go build ./...'
   alias glint='golangci-lint run'
   alias ll='ls -lah'
   alias ..='cd ..'
   ```

10. **Downloads your project** if you gave one, into the folder you picked, and downloads the Go modules it depends on. An HTTPS address works without an SSH key.
    ```bash
    git clone https://github.com/you/api.git ~/projects/api
    cd ~/projects/api && go mod download
    ```

### Uninstalling

When you run `codify uninstall @codify/go-backend`, it asks whether you want to remove goenv or just some Go versions and tools. If you choose to remove goenv, it deletes `~/.goenv`, including all the Go versions in it, and removes its lines from your shell startup file. The Git and GitHub setup, aliases, browser, AI agent, and editor are also removed if you said yes to them. On Linux, it offers to remove `build-essential` and `curl`. If you used local databases, Docker is uninstalled, and the data from every container is deleted, so back up before uninstalling. If you downloaded a project, it's never deleted. Instead, Codify reports an error and leaves the folder for you to delete if you want.
