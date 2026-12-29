# mise

[mise](https://mise.jdx.dev) (mise-en-place) is a version manager for developer tools and programming languages. It installs and switches between versions of Node.js, Python, Ruby, Go, Java, Terraform and hundreds of other tools between projects. It began as a faster rewrite of asdf and reads the same `.tool-versions` files. Many people use it to replace asdf, rbenv, pyenv and nvm with a single binary.

Installs mise, activates it in your shell, and sets up tool versions you want everywhere (your global defaults) and mise settings. Part of the [mise group](https://codifycli.com/resources/groups/mise).

## How it works

On macOS and Linux, Codify runs the official installer from `mise.run`, which places the release binary at `~/.local/bin/mise` and adds `~/.local/bin` to `PATH` in your shell RC file. Homebrew is not used because mise's docs warn that the Homebrew build can be noticeably larger and slower than the release binary. `mise self-update` keeps it updated.

Codify adds `eval "$(mise activate zsh)"` (or `bash`) to your shell RC file, which puts the right tool versions on your `PATH` in new terminals. It doesn’t add it if your RC file already has a `mise activate` line.

`tools` accepts the same `tool@version` strings as `mise use -g`. For each one, Codify runs `mise use --global` to install the tool and write it to `~/.config/mise/config.toml`:

```json
{
  "type": "mise",
  "tools": ["node@lts", "python@3.13", "python@3.12", "go@latest", "npm:prettier@3"],
  "settings": { "experimental": true, "python.uv_venv_auto": true }
}
```

The version you write is saved, and mise interprets it:

- `node@22` uses the newest 22.x release, `python@3.12.4` exactly that release.
- `node@lts` is the current Node.js LTS and `go@latest` the newest Go. mise itself doesn't move these when a new release comes out, so Codify checks with `mise outdated` on every plan and installs the new release when there is one. Older installs stay until you remove them.
- List a tool twice to keep two versions. The first one is the default.
- Tools outside mise's registry work with a backend prefix: `npm:prettier@3`, `cargo:ripgrep@latest`, `github:BurntSushi/ripgrep@latest`.

Removing a tool from the list executes `mise unuse --global tool@version`. This removes the entry from the config and deletes the install unless it is used in the `mise.toml` of another project. Tools added manually with `mise use -g` are not removed.

`mise settings set` validates the name and type of `settings` and writes them to the `[settings]` section of the same file. Nested settings are specified using dots (`python.uv_venv_auto`). Settings that accept multiple values are specified as a list. Settings that are not specified remain unchanged. See the [settings reference](https://mise.jdx.dev/configuration/settings.html) for a list of all settings.

## Destroying

Run `codify destroy mise` to choose tools to remove, or remove mise itself. Removing mise will remove `~/.local/bin/mise`, remove all installed tool versions, mise's state and cache, and remove the activation line from your shell RC file.

Reinstalling mise after a destroy restores the same tools and settings, because your config in `~/.config/mise` is preserved. If mise was installed via a package manager (Homebrew, apt, dnf), destroy will not modify anything and will ask you to first uninstall mise using the package manager, e.g. `brew uninstall mise`.

## Notes

- If mise is already installed, from Homebrew or anywhere else, Codify uses that install and doesn't add a second one. To move to the release binary, run `brew uninstall mise` and apply again.
- For a tool that needs options, such as the binary name of a `github:` tool, use [mise-tool](https://codifycli.com/resources/mise-tool). Keep each tool in one place. Listing the same tool in `tools` and in a `mise-tool` makes them overwrite each other's versions.
- Project versions go in a `mise.toml` or `.tool-versions` file in the project. [mise-install](https://codifycli.com/resources/mise-install) installs them.
- Some tools build from source (Ruby, and Python on some systems), so the first install can take a few minutes and may need build dependencies.
- Codify only activates mise in bash and zsh. For fish, add `mise activate fish | source` to your `config.fish` yourself.
- [asdf](https://codifycli.com/resources/asdf) does the same job with plugins. Pick one of the two, because running both puts two sets of shims on your `PATH`.
