Go is a programming language from Google that's popular for backends: web servers, APIs and the tools around them. A Go program compiles into a single file that runs on its own, and Go comes with its own commands to build, test and format code.

A Go backend usually needs a few tools on top of Go itself, like a linter that catches mistakes and something to manage the database. This template installs Go with goenv, a version manager that keeps several Go versions side by side, and installs those tools with `go install`, Go's own way of installing programs.

This template installs Go and its tools. It also asks about a few extras, all optional: Git and GitHub, a code editor, an AI coding agent, a web browser, shell aliases, local databases and downloading a project you already have.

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

`codify uninstall @codify/go-backend` asks whether to remove only some Go versions and tools or goenv itself. Removing goenv deletes `~/.goenv` with every Go version in it and takes its lines out of your shell startup file. It also removes what you said yes to: the editor, AI agent, browser, aliases and the Git and GitHub setup. On Linux it offers to remove `curl` and `build-essential`. If you ran local databases, Docker is uninstalled and every container's data goes with it, so back up first. A downloaded project is never deleted. Codify reports it as an error and leaves the folder for you to delete if you want.
