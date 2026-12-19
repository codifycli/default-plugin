# mise

[mise](https://mise.jdx.dev) (short for mise-en-place) is a version manager for programming languages and developer tools. It installs Node.js, Python, Ruby, Go, Java, Terraform and hundreds of other tools, and switches between their versions as you move between projects. It started as a faster rewrite of asdf and reads the same `.tool-versions` files, so a lot of people use it to replace nvm, pyenv, rbenv and asdf with one binary.

This resource installs mise, turns it on in your shell, and sets the tool versions you want everywhere (your global defaults) along with mise's own settings. Part of the [mise group](https://codifycli.com/resources/groups/mise).

## How it works

On macOS and Linux, Codify runs the official installer from `mise.run`, which puts the release binary in `~/.local/bin/mise`, and adds `~/.local/bin` to `PATH` in your shell RC file. It doesn't use Homebrew: mise's docs warn that the Homebrew build can be noticeably slower and larger than the release binary. `mise self-update` keeps it current.

Codify then adds `eval "$(mise activate zsh)"` (or `bash`) to your shell RC file. That line is what puts the right tool versions on your `PATH` in every new terminal. If your RC file already has a `mise activate` line, Codify leaves it alone.

`tools` takes the same `tool@version` strings as `mise use -g`. Codify runs `mise use --global` for each one, which installs the tool and writes it to `~/.config/mise/config.toml`:

```json
{
  "type": "mise",
  "tools": ["node@lts", "python@3.13", "python@3.12", "go@latest", "npm:prettier@3"],
  "settings": { "experimental": true, "python.uv_venv_auto": true }
}
```

The version is saved the way you wrote it, and mise works out what it means:

- `node@22` uses the newest 22.x release, `python@3.12.4` exactly that release.
- `node@lts` is the current Node.js LTS and `go@latest` the newest Go. mise itself doesn't move these when a new release comes out, so Codify checks with `mise outdated` on every plan and installs the new release when there is one. Older installs stay until you remove them.
- List a tool twice to keep two versions. The first one is the default.
- Tools outside mise's registry work with a backend prefix: `npm:prettier@3`, `cargo:ripgrep@latest`, `github:BurntSushi/ripgrep@latest`.

Taking a tool out of the list runs `mise unuse --global tool@version`. That removes the entry from the config and deletes the install unless another project's `mise.toml` still uses it. Tools you added with `mise use -g` by hand stay put.

`settings` are set with `mise settings set`, which checks the name and the type, and end up in the `[settings]` section of the same file. Use dots for nested settings (`python.uv_venv_auto`) and a list for settings that take several values. Settings you don't list stay as they are. The [settings reference](https://mise.jdx.dev/configuration/settings.html) lists them all.

## Destroying

`codify destroy mise` asks which tools to remove, or whether to remove mise itself. Removing mise deletes `~/.local/bin/mise`, deletes every installed tool version along with mise's state and cache, and takes the activation line out of your shell RC file.

Your config in `~/.config/mise` is kept, so reinstalling mise brings the same tools and settings back. If a package manager installed mise (Homebrew, apt, dnf), the destroy stops before changing anything and asks you to remove it with that package manager first, for example `brew uninstall mise`.

## Notes

- If mise is already installed, from Homebrew or anywhere else, Codify uses that install and doesn't add a second one. To move to the release binary, run `brew uninstall mise` and apply again.
- For a tool that needs options, such as the binary name of a `github:` tool, use [mise-tool](https://codifycli.com/resources/mise-tool). Keep each tool in one place: listing the same tool in `tools` and in a `mise-tool` makes them overwrite each other's versions.
- Project versions go in a `mise.toml` or `.tool-versions` file in the project. [mise-install](https://codifycli.com/resources/mise-install) installs them.
- Some tools build from source (Ruby, and Python on some systems), so the first install can take a few minutes and may need build dependencies.
- Codify only activates mise in bash and zsh. For fish, add `mise activate fish | source` to your `config.fish` yourself.
- [asdf](https://codifycli.com/resources/asdf) does the same job with plugins. Pick one of the two; running both puts two sets of shims on your `PATH`.
