# rust

[Rust](https://www.rust-lang.org) is a programming language that emphasizes speed and memory safety. You install Rust with the official installer, [rustup](https://rustup.rs). Rustup installs and manages updates to the Rust compiler, and includes `cargo`, Rust's package manager and build tool.

This resource uses rustup to install Rust and `cargo install` to install command line tools.

## How it works

Codify runs the rustup installer with the default profile. This installs the stable toolchain (`rustc`, `cargo`, `rustfmt`, `clippy`) to `~/.rustup` and `~/.cargo` and adds `~/.cargo/bin` to your PATH.

`cargo install` builds and installs each entry in `cargoPackages`. Use `name@version` to pin a version:

```json
[
  {
    "type": "rust",
    "cargoPackages": ["ripgrep", "fd-find", "bat@0.24.0"]
  }
]
```

If you remove a package from the list, it will be uninstalled on the next apply. Packages you installed with `cargo install` manually won't be uninstalled.

Sometimes you need a project to use a different Rust than your default: a nightly, or an older release pinned in its CI.
`toolchainOverrides` pins a folder's toolchain, just like `rustup override set`. `cargo` and
`rustc` in that folder use the pinned toolchain, while your default remains elsewhere.

```json
[
  {
    "type": "rust",
    "toolchainOverrides": [{ "directory": "~/projects/meetily", "toolchain": "1.99.1" }]
  }
]
```

```bash
rustup toolchain install 1.99.1
rustup override set 1.99.1 --path ~/projects/meetily
```

The folder does not need to exist, so the override can be set before the project is cloned. Removing an entry from the
list runs `rustup override unset` on the folder, but does not uninstall the toolchain. Other folders that have
overrides set manually via rustup are unaffected.

## Destroying

`codify destroy rust` will ask if you want to uninstall any cargo packages or remove Rust itself. If you remove Rust, this will run `rustup self uninstall`, removing all toolchains and packages installed with cargo.

## Notes

- `cargo install` compiles from source, so the first apply with several packages can take a while. On macOS, Codify adds the Xcode Command Line Tools to the plan when they're missing.
- Use the crate name, which isn't always the name of the command: `fd` is published as `fd-find`.
