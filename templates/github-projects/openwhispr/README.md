OpenWhispr is an open source dictation app for macOS, Windows and Linux. Hold a shortcut, speak, and it types what you said into whatever app you're in. It can transcribe on your own computer with Whisper or NVIDIA Parakeet, so your voice never leaves it, or use a cloud service. It's built with Electron, so the app is a React interface on top of Node.js, plus a few small native helpers for pasting and reading the keyboard.

This template prepares your computer to work on OpenWhispr itself. It downloads the code, installs Node.js 24, the compilers and libraries needed to build OpenWhispr's native helpers, and the app's dependencies, so that you can open the app with `npm run dev`. It asks you where to put the code, and can also set up Git and GitHub, a code editor and an AI coding agent.

### What it does

1. **Installs the compilers.** On Linux, Codify installs the C compiler and the libraries OpenWhispr's paste, key and text helpers link with (X11, GLib, AT-SPI), the same packages OpenWhispr's own CI installs. On a Mac those helpers are written in Swift, and Codify installs the Xcode Command Line Tools to compile them.
   ```bash
   sudo apt-get install -y build-essential pkg-config git libx11-dev libxtst-dev libxext-dev \
     libglib2.0-dev libatspi2.0-dev   # Linux
   xcode-select --install             # macOS
   ```

2. **Installs Node.js 24** with nvm, a tool that keeps several Node.js versions side by side. OpenWhispr pins Node 24 in its `.nvmrc` file, and an npm from another major version rewrites the lockfile, so Codify makes 24 your default.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install 24
   nvm alias default 24
   ```

3. **Downloads OpenWhispr's code** into `~/projects/openwhispr` (`~` is your home folder).
   ```bash
   git clone https://github.com/OpenWhispr/openwhispr.git ~/projects/openwhispr
   ```

4. **Installs the app's dependencies** exactly as the lockfile lists them. npm then runs OpenWhispr's own setup step, which applies the fixes in its `patches/` folder and rebuilds the native Node modules, like the SQLite database, for Electron. This runs again when the lockfile changes.
   ```bash
   cd ~/projects/openwhispr
   npm ci
   ```

5. **Installs extras** if you picked them: VS Code, Cursor or WebStorm, Claude Code or Codex, and [Git with GitHub](https://codifycli.com/templates/codify/github) (your name and email on commits, the GitHub CLI and an SSH key).

Run `npm run dev` in `~/projects/openwhispr`. The first start compiles the native helpers and downloads what OpenWhispr runs locally (sherpa-onnx for Parakeet, the Qdrant search database, a small embedding model, a voice activity model and yt-dlp), so it takes a few minutes. Speech models themselves are downloaded later from the app's settings. On a Mac, the app asks for the microphone and for Accessibility, which it needs to paste for you. While you develop, macOS shows the request for your terminal or Electron.

### Uninstalling

`codify uninstall @github-projects/openwhispr` removes the Xcode Command Line Tools and nvm with every Node.js version it installed, and asks before removing the apt packages. If you use the Command Line Tools for other tools on your Mac (as `git` and Homebrew do), skip that one. It never deletes the `~/projects/openwhispr` folder, so remove it yourself if you no longer want it.
