Rust is a programming language for building fast, reliable software: command line tools, web servers, game engines, parts of browsers. Its compiler checks your program's memory usage before running it, catching a whole class of crashes early. You install it using rustup, Rust's official installer, which also installs cargo, the tool for building your projects, running tests and downloading libraries (called crates).

This template installs Rust and the C linker it needs on Linux, and offers to install Git and GitHub, an editor set up for Rust, an AI coding agent, two popular cargo tools and a few short aliases.

### What it does

1. **Set up Git and GitHub**, if you asked for it, with the [@codify/github](https://codifycli.com/templates/codify/github) template: your name and email on commits, a GitHub CLI login and an SSH key on your GitHub account.

2. **Install a C linker on Linux.** Rust hands the last step of every build to the system's linker. On Linux, Codify installs GCC with your package manager (`build-essential` on Ubuntu and Debian, `gcc`, `gcc-c++` and `make` on Fedora). A Mac already has one from the Xcode Command Line Tools.
   ```bash
   sudo apt install build-essential
   ```

3. **Install Rust with rustup.** The stable toolchain (`rustc`, `cargo`, `rustfmt` and `clippy`) goes into `~/.rustup` and `~/.cargo` (`~` is your home folder), and `~/.cargo/bin` is added to your PATH so your terminal finds the commands.
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
   ```
   If you asked for the cargo tools, it then builds and installs cargo-watch, which reruns a command each time you save, and cargo-nextest, a faster test runner. They're compiled on your computer, so this takes a few minutes.
   ```bash
   cargo install cargo-watch cargo-nextest
   ```

4. **Your editor** is set up next, if you picked one. VS Code and Cursor get rust-analyzer (completion, errors as you type), CodeLLDB (the debugger) and Even Better TOML (for `Cargo.toml`). Rust files are formatted on save, and the editor checks your code with clippy, which catches more mistakes than a plain build. These lines are merged into `settings.json`:
   ```json
   {
     "[rust]": { "editor.defaultFormatter": "rust-lang.rust-analyzer", "editor.formatOnSave": true },
     "rust-analyzer.check.command": "clippy"
   }
   ```
   RustRover is JetBrains' Rust IDE and needs no extensions. It's a large download, free for non-commercial use.

5. **An AI coding agent** gets installed: Claude Code unless you chose Codex or None.

6. **Shell aliases** are added, if you asked: `cb` for `cargo build`, `cr` for `cargo run`, `ct` for `cargo test`, `ccl` for `cargo clippy` and `cf` for `cargo fmt`.

After the apply, open a new terminal and try `cargo new hello && cd hello && cargo run`.

### Uninstalling

`codify uninstall @codify/rust` runs `rustup self uninstall`, removing all Rust toolchains and everything installed with `cargo install`. It also removes the editor, the agent, the aliases and GCC on Linux. It does not remove your projects or the crates cached inside them.
