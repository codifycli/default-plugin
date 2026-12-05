# rust

Installs [Rust](https://www.rust-lang.org) with [rustup](https://rustup.rs), the official toolchain installer, and installs command-line tools with `cargo install`.

## How it works

Codify runs the rustup installer with the default profile, which installs the stable toolchain (`rustc`, `cargo`, `rustfmt`, `clippy`) into `~/.rustup` and `~/.cargo` and adds `~/.cargo/bin` to your PATH.

Each entry in `cargoPackages` is built and installed with `cargo install`. Pin a version with `name@version`:

```json
[
  {
    "type": "rust",
    "cargoPackages": ["ripgrep", "fd-find", "bat@0.24.0"]
  }
]
```

Removing a package from the list uninstalls it on the next apply. Packages you installed yourself and never listed are left alone.

## Destroying

`codify destroy rust` asks which cargo packages to uninstall, or whether to remove Rust itself. Removing Rust runs `rustup self uninstall`, which deletes every toolchain and every package installed with cargo.

## Notes

- `cargo install` compiles from source, so the first apply with several packages can take a while. On macOS, Codify adds the Xcode Command Line Tools to the plan when they're missing.
- Use the crate name, which isn't always the name of the command: `fd` is published as `fd-find`.
