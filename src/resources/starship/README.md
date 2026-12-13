# starship

The prompt is the bit of text your terminal shows before each command, like `ada@laptop ~ %`. [Starship](https://starship.rs) replaces it with one that tells you more about where you are: the git branch and whether you have uncommitted changes, the Node, Python or Rust version a project uses, how long the last command took and whether it failed. It is a single program written in Rust, so it stays fast, and it works the same in zsh and bash.

This resource installs Starship, adds it to your shell startup file and writes its settings file, `~/.config/starship.toml`, either from one of Starship's ready made presets or from the keys you list.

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

On macOS Codify installs Starship with Homebrew, and on Arch Linux with pacman. Other Linux distributions don't all package it (Ubuntu 24.04 doesn't), so Codify downloads the static build from Starship's GitHub releases and puts it in `/usr/local/bin/starship`, which is what Starship's own install script does. That step asks for your password.

Then it adds `eval "$(starship init zsh)"` (or `bash`) to the end of your `.zshrc` or `.bashrc`. The line has to come after anything else that sets the prompt, an Oh My Zsh theme for example, or that prompt wins. Codify applies [oh-my-zsh](https://codifycli.com/resources/oh-my-zsh) first when both are in your config. An init line you added yourself is found and left as it is. Set `shellHook` to `false` to manage the line yourself.

`preset` runs `starship preset <name> -o ~/.config/starship.toml` and writes the name on the first line of the file (`# Starship preset: tokyo-night (written by Codify)`), which is how the next run knows which preset you have. Changing the preset writes the file again. If you already had a `starship.toml` that Codify didn't write, it is copied to `starship.toml.bak` first. Run `starship preset --list` to see the presets, or browse them with screenshots on [starship.rs/presets](https://starship.rs/presets/).

`settings` holds keys of `starship.toml` and is merged into the file after the preset. Tables are merged key by key, so `{ "aws": { "disabled": true } }` turns the AWS module off and keeps the symbol the preset gave it. Codify only compares and changes the keys you list. Once it writes settings it rewrites the file, which drops the comments the preset came with. [Starship's configuration docs](https://starship.rs/config/) list every module and option.

If you set `STARSHIP_CONFIG`, Codify reads and writes that file instead.

Open a new terminal after the first apply to see the new prompt.

## Destroying

Destroying removes the init line from your startup files, then uninstalls Starship the way Codify installed it: `brew uninstall`, `pacman -R`, or deleting `/usr/local/bin/starship`. A Starship you installed another way (with cargo, say) is left where it is. `starship.toml` stays, so your settings are there if you install it again.

## Notes

- Most presets use icons from a Nerd Font and show empty boxes without one. Install one with [nerd-fonts](https://codifycli.com/resources/nerd-fonts) and pick it in your terminal's settings. `plain-text-symbols` and `no-nerd-font` work with any font.
- The init line works with zsh and bash. With fish or another shell the apply stops with an error: follow [Starship's setup guide](https://starship.rs/guide/#step-2-set-up-your-shell-to-use-starship) and set `shellHook` to `false`.
