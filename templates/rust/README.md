Rust is a programming language for fast, reliable software: command line tools, servers, game engines, browser parts. Its compiler checks how your program uses memory before it runs, which catches a whole class of crashes early. You install it with rustup, Rust's official installer, which also brings cargo, the tool that builds your projects, runs tests and downloads libraries (called crates).

This template installs Rust and the C linker it needs on Linux. It asks whether you also want Git and GitHub, an editor set up for Rust, an AI coding agent, two popular cargo tools and a few short aliases.

### What it does

1. **Sets up Git and GitHub**, if you asked for it, with the [@codify/github](https://codifycli.com/templates/codify/github) template: your name and email on commits, a GitHub CLI login and an SSH key on your GitHub account.

2. **Installs a C linker on Linux.** Rust hands the last step of every build to the system's linker. On Linux, Codify installs GCC with your package manager (`build-essential` on Ubuntu and Debian, `gcc`, `gcc-c++` and `make` on Fedora). A Mac already has one from the Xcode Command Line Tools.
   ```bash
   sudo apt install build-essential
   ```

3. **Installs Rust with rustup.** The stable toolchain (`rustc`, `cargo`, `rustfmt` and `clippy`) goes into `~/.rustup` and `~/.cargo` (`~` is your home folder), and `~/.cargo/bin` is added to your PATH so your terminal finds the commands.
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
   ```
   If you asked for the cargo tools, it then builds and installs cargo-watch, which reruns a command each time you save, and cargo-nextest, a faster test runner. They're compiled on your computer, so this takes a few minutes.
   ```bash
   cargo install cargo-watch cargo-nextest
   ```

4. **Sets up your editor**, if you picked one. VS Code and Cursor get rust-analyzer (completion, errors as you type), CodeLLDB (the debugger) and Even Better TOML (for `Cargo.toml`). Rust files are formatted on save, and the editor checks your code with clippy, which catches more mistakes than a plain build. These lines are merged into `settings.json`:
   ```json
   {
     "[rust]": { "editor.defaultFormatter": "rust-lang.rust-analyzer", "editor.formatOnSave": true },
     "rust-analyzer.check.command": "clippy"
   }
   ```
   RustRover is JetBrains' Rust IDE and needs no extensions. It's a large download, free for non-commercial use.

5. **Installs an AI coding agent**: Claude Code unless you chose Codex or None.

6. **Adds shell aliases**, if you asked: `cb` for `cargo build`, `cr` for `cargo run`, `ct` for `cargo test`, `ccl` for `cargo clippy` and `cf` for `cargo fmt`.

Open a new terminal after the apply, then try `cargo new hello && cd hello && cargo run`.

### Uninstalling

`codify uninstall @codify/rust` runs `rustup self uninstall`, which deletes every Rust toolchain and everything installed with `cargo install`. It also removes the editor, the agent, the aliases and, on Linux, GCC. Your projects and the crates cached inside them stay where they are.
