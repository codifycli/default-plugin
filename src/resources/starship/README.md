# starship

Your terminal shows a prompt before each command, e.g. `ada@laptop ~ %`. [Starship](https://starship.rs) replaces the prompt with a more informative one: it shows the git branch and whether you have uncommitted changes, the Node, Python or Rust version of a project, how long the last command took and whether it failed. It is written in Rust, so it is fast, and works the same in zsh and bash.

This resource installs Starship, adds it to your shell startup file and writes its settings file, `~/.config/starship.toml`, from one of Starship's ready made presets or from keys you list.

## How it works

```json
[
  { "type": "nerd-fonts", "fonts": ["JetBrainsMono"] },
  {
    "type": "starship",
    "preset": "tokyo-night",
    "settings": {
      "add_newline": false,
      "aws": { "disabled": true }
    }
  }
]
```

On macOS, Codify installs Starship using Homebrew. On Arch Linux, it uses pacman. Not all Linux distributions package it (Ubuntu 24.04 doesn't), so Codify downloads the static build from Starship's GitHub releases and installs it to `/usr/local/bin/starship`, just like Starship's install script does. You'll be asked for your password for that step.

It appends `eval "$(starship init zsh)"` (or `bash`) to the end of your `.zshrc` or `.bashrc`. This line needs to appear after anything else that sets the prompt (e.g. an Oh My Zsh theme), otherwise that prompt wins. If both are in your config, Codify applies [oh-my-zsh](https://codifycli.com/resources/oh-my-zsh) first. If you add an init line yourself, Codify will find it and leave it as is. You can manage the line yourself by setting `shellHook` to `false`.

`preset` runs `starship preset <name> -o ~/.config/starship.toml` and records the name on the first line of the file (`# Starship preset: tokyo-night (written by Codify)`). This is how it knows the current preset the next time you run it. If you change the preset, it writes the file again. If you already have a `starship.toml` that wasn't written by Codify, it makes a copy at `starship.toml.bak` first. You can list the presets with `starship preset --list` or view them with screenshots on [starship.rs/presets](https://starship.rs/presets/).

`settings` is a list of keys from `starship.toml` that get merged into the file after the preset. Tables are merged key by key, so `{ "aws": { "disabled": true } }` disables the AWS module but keeps the symbol from the preset. Codify only changes or compares the keys you list. When it writes settings it rewrites the file, which loses the comments that came with the preset. See [Starship's configuration docs](https://starship.rs/config/) for the full list of modules and options.

When `STARSHIP_CONFIG` is set, Codify reads and writes that file.

After the first apply, open a new terminal to see the new prompt.

## Destroying

Destroying removes the init line from your startup files and uninstalls Starship as Codify installed it: `brew uninstall`, `pacman -R`, or deleting `/usr/local/bin/starship`. If you installed Starship another way (with cargo, say), it stays installed. Your `starship.toml` is kept, so if you install Starship again your settings are still there.

## Notes

- Most presets use icons from a Nerd Font and show empty boxes without one. Install one with [nerd-fonts](https://codifycli.com/resources/nerd-fonts) and pick it in your terminal's settings. `plain-text-symbols` and `no-nerd-font` work with any font.
- The init line works with zsh and bash. With fish or another shell the apply stops with an error: follow [Starship's setup guide](https://starship.rs/guide/#step-2-set-up-your-shell-to-use-starship) and set `shellHook` to `false`.
