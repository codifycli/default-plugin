Meetily is an open source AI meeting assistant that records meetings, transcribes them on your own computer with Whisper, and writes notes and summaries with a local or cloud language model, so recordings never have to leave your machine. It's a desktop app built with Tauri, with a Rust backend and a Next.js interface, and it's open to contributions on GitHub.

Building it needs a Rust toolchain, Node.js with a specific pnpm, CMake for whisper.cpp and llama.cpp, some system libraries on Linux, and a sidecar program that you build and copy into place before the first start. The template does all of it, following Meetily's build guide, so that `pnpm run tauri:dev` launches the app. It asks where you want the code, and offers Git, an editor and an AI coding agent.

### Before you apply

The first build compiles llama.cpp, whisper.cpp and a few hundred Rust crates. Expect 10 to 20 minutes and a few GB of disk space.

### What it does

1. **Installs the build tools.** On Linux, Codify installs the libraries Meetily builds against with apt: WebKitGTK for the app window, ALSA and PulseAudio for audio, OpenBLAS, the X11 libraries, CMake, clang and OpenSSL. On a Mac it installs CMake with Homebrew, which also brings the Xcode Command Line Tools (the compiler).
   ```bash
   sudo apt-get install -y build-essential cmake git curl file pkg-config clang libclang-dev libssl-dev \
     libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libasound2-dev libpulse-dev \
     libopenblas-dev libx11-dev libxtst-dev libxrandr-dev   # Linux
   brew install cmake                                         # macOS
   ```

2. **Installs Rust** with rustup, the official installer, into `~/.rustup` and `~/.cargo` (`~` is your home folder), and pins the Meetily folder to Rust 1.99.1, the version Meetily's own builds use. Rust 1.100 changed where build scripts put their files, and the versions of Tauri and llama.cpp's Rust bindings Meetily uses still expect the old layout, so the app doesn't build with the latest Rust yet. Only the Meetily folder uses 1.99.1, and everywhere else you keep the latest stable.
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
   rustup toolchain install 1.99.1
   rustup override set 1.99.1 --path ~/projects/meetily
   ```

3. **Points whisper-rs at its bundled bindings** (Linux only). The Rust library Meetily uses for Whisper generates its connection to whisper.cpp at build time with a tool that predates clang 20. With the clang of current distributions, like Ubuntu 26.04's clang 21, that step silently produces an empty structure and the app doesn't compile. Codify adds one line to your shell startup file so the library uses the bindings it ships for its own copy of whisper.cpp instead. Only projects built on whisper-rs read it.
   ```bash
   echo 'export WHISPER_DONT_GENERATE_BINDINGS=1' >> ~/.bashrc
   ```

4. **Installs Node.js and pnpm 9.15.9.** If nvm already has Node.js 20 or newer, Codify keeps it, and otherwise it installs the newest LTS release. Meetily's build guide installs pnpm 9.15.9 exactly, and its lockfile is pnpm 9's, so that's the version Codify installs. If you already have pnpm, Codify switches it to 9.15.9, which changes the pnpm your other projects use too.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts            # only when no installed version is 20 or newer
   curl -fsSL https://get.pnpm.io/install.sh | PNPM_VERSION=9.15.9 sh -
   ```

5. **Downloads Meetily's code** into `~/projects/meetily`.
   ```bash
   git clone https://github.com/Zackriya-Solutions/meetily.git ~/projects/meetily
   ```

6. **Installs the app's dependencies** exactly as the lockfile lists them. This runs again when the lockfile changes.
   ```bash
   cd ~/projects/meetily/frontend
   pnpm install --frozen-lockfile
   ```

7. **Builds the llama-helper sidecar.** The app runs this small program next to itself for local summaries, and looks for it in `frontend/src-tauri/binaries/` under a name that ends with your machine's target, like `llama-helper-aarch64-apple-darwin`. Codify builds it and copies it there, the step Meetily's build guide has you do by hand. Like Meetily's own CI, it tells llama.cpp's build not to look for OpenSSL, because on a Mac it would find Homebrew's and fail. Skipped once it's in place.
   ```bash
   cd ~/projects/meetily
   CMAKE_DISABLE_FIND_PACKAGE_OpenSSL=TRUE cargo build -p llama-helper
   mkdir -p frontend/src-tauri/binaries
   cp target/debug/llama-helper "frontend/src-tauri/binaries/llama-helper-$(rustc -vV | sed -n 's/^host: //p')"
   ```

8. **Installs extras** if you picked them: VS Code, Cursor or RustRover, Claude Code or Codex, and [Git with GitHub](https://codifycli.com/templates/codify/github) (your name and email on commits, the GitHub CLI and an SSH key).

In `~/projects/meetily/frontend`, run `pnpm run tauri:dev`. The first start downloads an ffmpeg binary next to llama-helper and compiles the app, so it takes a while, and after that it starts quickly. To record what your speakers play on Linux, you also need PulseAudio, or PipeWire with its PulseAudio service, which most desktop distributions already run.

### Uninstalling

`codify uninstall @github-projects/meetily` removes Rust with all its toolchains (and the folder's 1.99.1 pin), the `WHISPER_DONT_GENERATE_BINDINGS` line, nvm with every Node.js version it installed, and pnpm, and asks before removing the Homebrew or apt packages. It never deletes the `~/projects/meetily` folder, so delete it yourself when you no longer want it.
