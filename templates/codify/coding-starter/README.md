Writing code requires a few things on your computer: the language itself, a code editor to write in and usually Git to keep a history of your changes and send them to GitHub. For most languages, the best way to install them is with a version manager, a small tool that installs the language in your home folder and lets each project use the version it needs.

This template sets up what a new developer needs, regardless of what language they pick. You can skip any of the questions: which languages you want (JavaScript, Python, Ruby, Go, Rust or Java), Git and GitHub, a code editor, an AI coding agent, a web browser and shell aliases.

### What it does

1. **Installs build tools on Linux** (`curl` and `build-essential`, the compilers some packages need) with apt. A Mac gets them from Apple's Command Line Tools when something needs them.

2. **Sets up Git and GitHub** if you said yes, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email, adds an SSH key to your GitHub account and can download one of your projects. A downloaded project's dependencies are installed once the languages below are.

3. **Installs each language you picked** with its usual version manager. They add a line to `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens (`~` is your home folder), so open a new terminal afterwards.

   | Language | Tool | What you get |
   |---|---|---|
   | JavaScript | nvm and pnpm | the Node.js nvm already has, else the newest LTS (long-term support) release, and pnpm to install packages |
   | Python | uv | Python 3.14 |
   | Ruby | rbenv | the Ruby rbenv already has, else the newest Ruby, built on your computer (takes a few minutes) |
   | Go | goenv | the Go goenv already has if it's 1.21 or newer (from 1.21 on Go downloads newer toolchains by itself), else the newest Go, plus gopls, which gives editors Go autocomplete |
   | Rust | rustup | the stable Rust compiler and cargo |
   | Java | jenv | JDK 21, from Homebrew on a Mac (`openjdk@21`) or apt on Linux (`openjdk-21-jdk`) |

   For JavaScript, by hand, that's:
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts             # only when nvm has no Node.js yet
   nvm alias default <version>   # only when no default is set
   curl -fsSL https://get.pnpm.io/install.sh | sh -
   ```
   The others work the same way: `uv python install 3.14 --default`, `rbenv install`, `goenv install`, rustup's installer from https://sh.rustup.rs, and `jenv add`.

4. **Installs your code editor**, if you picked one.
   - VS Code gets GitLens (who changed each line and when) and EditorConfig, plus an extension for each language you picked: ESLint and Prettier for JavaScript, Python and Ruff, Ruby LSP, Go, rust-analyzer, or the Java pack. These settings go into its `settings.json`:
     ```json
     "editor.formatOnSave": true,
     "files.autoSave": "afterDelay",
     "files.trimTrailingWhitespace": true,
     "files.insertFinalNewline": true
     ```
   - Cursor gets the same two extensions and settings. It offers the language extensions itself the first time you open one of those files.
   - JetBrains installs the IDE made for each language: WebStorm, PyCharm, RubyMine, GoLand, RustRover or IntelliJ IDEA (for Java, or when you picked no language). Each is a large download and the paid ones need a license after the trial.

5. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

6. **Installs Chrome, Firefox or Brave** if you picked a browser.

7. **Adds shell aliases** if you said yes: `ll` for `ls -lah` and `..` for `cd ..`, plus one per language you picked: `pd` (`pnpm dev`), `va` (`source .venv/bin/activate`), `be` (`bundle exec`), `gor` (`go run .`) and `cr` (`cargo run`).

### Uninstalling

Run `codify uninstall @codify/coding-starter` to remove your selections. For each language, you'll be asked which versions to remove, or whether to remove the version manager itself, which removes all versions installed through it. For rustup, that includes all toolchains and cargo packages. It will also remove the editor, AI agent, browser, aliases, and the Git and GitHub setup. It never touches your projects.
