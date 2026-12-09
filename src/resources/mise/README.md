# mise

[mise](https://mise.jdx.dev) (short for mise-en-place) is a version manager for programming languages and developer tools. It installs Node.js, Python, Ruby, Go, Java, Terraform and hundreds of other tools, and switches between their versions as you move between projects. It started as a faster rewrite of asdf and reads the same `.tool-versions` files, so a lot of people use it to replace nvm, pyenv, rbenv and asdf with one binary.

This resource installs mise, turns it on in your shell, and sets the tool versions you want everywhere (your global defaults).

## How it works

On macOS, mise is installed with Homebrew. On Linux, Codify runs the official installer from `mise.run`, which puts the binary in `~/.local/bin/mise`, and adds `~/.local/bin` to `PATH` in your shell RC file.

Codify then adds `eval "$(mise activate zsh)"` (or `bash`) to your shell RC file. That line is what puts the right tool versions on your `PATH` in every new terminal. If your RC file already has a `mise activate` line, Codify leaves it alone.

`tools` takes the same `tool@version` strings as `mise use -g`. Codify runs `mise use --global` for each one, which installs the tool and writes it to `~/.config/mise/config.toml`:

```json
{
  "type": "mise",
  "tools": ["node@lts", "python@3.13", "python@3.12", "go@latest", "npm:prettier@3"]
}
```

The version is saved the way you wrote it, and mise works out what it means:

- `node@22` uses the newest 22.x release, `python@3.12.4` exactly that release.
- `node@lts` is the current Node.js LTS, `go@latest` the newest Go.
- List a tool twice to keep two versions. The first one is the default.
- Tools outside mise's registry work with a backend prefix: `npm:prettier@3`, `cargo:ripgrep@latest`, `ubi:BurntSushi/ripgrep@latest`.

Codify reads the global config back with `mise ls --global`, so it compares what you wrote (`lts`) and not the release it resolved to. mise doesn't move `lts` or `latest` to a newer release by itself; run `mise upgrade` for that.

Taking a tool out of the list runs `mise unuse --global tool@version`. That removes the entry from the config and deletes the install unless another project's `mise.toml` still uses it. Tools you added with `mise use -g` by hand stay put.

## Destroying

`codify destroy mise` asks which tools to remove, or whether to remove mise itself. Removing mise uninstalls it (with Homebrew, or by deleting `~/.local/bin/mise`), deletes every installed tool version along with mise's state and cache, and takes the activation line out of your shell RC file.

Your config in `~/.config/mise` is kept, so reinstalling mise brings the same tools back. If mise was installed by some other package manager (apt, dnf), Codify leaves the binary alone and tells you.

## Notes

- On macOS, mise is installed with Homebrew. Codify adds a `homebrew` resource to the plan if your config doesn't have one.
- Project versions go in a `mise.toml` or `.tool-versions` file in the project. This resource only manages the global ones. To install a project's tools, run `mise install` in it, for example with an [action](https://codifycli.com/resources/action).
- Some tools build from source (Ruby, and Python on some systems), so the first install can take a few minutes and may need build dependencies.
- Codify only activates mise in bash and zsh. For fish, add `mise activate fish | source` to your `config.fish` yourself.
- [asdf](https://codifycli.com/resources/asdf) does the same job with plugins. Pick one of the two; running both puts two sets of shims on your `PATH`.
