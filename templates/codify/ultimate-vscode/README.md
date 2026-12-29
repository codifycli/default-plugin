Visual Studio Code (VS Code) is Microsoft's free code editor and is one of the most used code editors. It is pretty plain out of the box. Most of what people like about it comes from extensions, small add-ons from its marketplace, and settings you change once and forget.

This template installs VS Code with a set of sensible settings and a few extensions that are almost universally useful. It prompts for which languages you work with (for extensions), whether to install the JetBrains Mono font, the font size, and which AI coding agent you want.

### What it does

1. **Install JetBrains Mono** if you said yes. It is a free font made for code. With ligatures on, pairs like `=>` and `!=` are drawn as single symbols. On a Mac it comes from Homebrew, on Debian and Ubuntu from apt, and on Fedora from dnf. Other Linux systems don't get it.
   ```bash
   brew install --cask font-jetbrains-mono       # macOS
   sudo apt-get install -y fonts-jetbrains-mono  # Debian, Ubuntu
   sudo dnf install -y jetbrains-mono-fonts      # Fedora
   ```

2. **Install VS Code.** On a Mac, Codify downloads it into `/Applications` and adds the `code` command to your terminal. On Debian and Ubuntu it installs Microsoft's package.

3. **Add the essential extensions:** EditorConfig (follows each project's indentation rules), Prettier (formats JavaScript, TypeScript, JSON, CSS, HTML, Markdown and YAML), Error Lens (shows errors next to the line), GitLens (who changed each line and when), Code Spell Checker and Material Icon Theme (file icons).
   ```bash
   code --install-extension editorconfig.editorconfig
   code --install-extension esbenp.prettier-vscode
   code --install-extension usernamehw.errorlens
   code --install-extension eamodio.gitlens
   code --install-extension streetsidesoftware.code-spell-checker
   code --install-extension pkief.material-icon-theme
   ```

4. **Change the settings** in your `settings.json` (`~/Library/Application Support/Code/User` on a Mac, `~/.config/Code/User` on Linux, where `~` is your home folder). Only these keys are written, so the rest of your settings stay. Among them:
   ```json
   "editor.fontFamily": "'JetBrains Mono', Menlo, Monaco, 'Courier New', monospace",
   "editor.fontLigatures": true,
   "editor.fontSize": 14,
   "editor.formatOnSave": true,
   "editor.minimap.enabled": false,
   "editor.stickyScroll.enabled": true,
   "editor.rulers": [100],
   "files.autoSave": "onFocusChange",
   "files.trimTrailingWhitespace": true,
   "files.insertFinalNewline": true,
   "workbench.iconTheme": "material-icon-theme",
   "terminal.integrated.fontFamily": "'JetBrains Mono', Menlo, monospace",
   "git.autofetch": true,
   "git.confirmSync": false,
   "telemetry.telemetryLevel": "off"
   ```
   The rest turn on bracket colors, smooth scrolling and linked editing of HTML tags, give the terminal the same font size and 10,000 lines of history, and quiet the release notes and GitLens welcome pages. `git.enableSmartCommit` commits all your changes when none are staged, and `git.confirmSync` off means syncing pushes and pulls without asking.

5. **Extensions for your languages** are added if you picked any: ESLint for JavaScript and TypeScript, Python, Pylance and Ruff for Python, Go, rust-analyzer for Rust and Container Tools for Docker.

6. **Claude Code** is installed with its VS Code extension, so you can chat with it in the sidebar, unless you chose Codex or None. Both are AI agents that read your code and make changes for you. Codex is installed for the terminal only.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   code --install-extension anthropic.claude-code
   ```

### Uninstalling

`codify uninstall @codify/ultimate-vscode` uninstalls VS Code. On Linux it also deletes `~/.config/Code` and `~/.vscode`, removing every setting and extension, including ones you added yourself. It also removes Claude Code or Codex and offers to remove the font.
