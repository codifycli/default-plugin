# oh-my-zsh

[Oh My Zsh](https://ohmyz.sh) is a community framework for configuring zsh, the default shell on macOS. It has around 300 plugins, which add aliases and tab completion for tools like git, docker and kubectl, and around 150 prompt themes. You specify a theme and the plugins you want in `~/.zshrc`, and Oh My Zsh loads them every time you open a terminal.

This resource installs Oh My Zsh and manages its theme, its plugins, plugins and themes from other git repositories, and how it updates itself.

## How it works

Codify clones the [ohmyzsh repository](https://github.com/ohmyzsh/ohmyzsh) to `~/.oh-my-zsh`. It does not run the official install script, because that script would replace your `~/.zshrc`, change your login shell and open a new shell. On Linux, Codify first installs zsh and git if they're missing.

A few lines in `~/.zshrc` (or `$ZDOTDIR/.zshrc`) configure Oh My Zsh. If these lines are not already in the file, Codify adds them to the top, so your own aliases and settings further down take precedence over Oh My Zsh's settings:

```sh
# Oh My Zsh (managed by Codify)
export ZSH="$HOME/.oh-my-zsh"
ZSH_THEME="agnoster"
plugins=(git docker zsh-autosuggestions)
source $ZSH/oh-my-zsh.sh
# End of Oh My Zsh
```

When Oh My Zsh was set up earlier with the official installer, Codify edits the `ZSH_THEME=`, `plugins=(...)` and `zstyle ':omz:update' mode` lines in place instead of adding a second copy. `ZSH` and `ZSH_CUSTOM` are read from the file if you moved them.

- `theme` sets `ZSH_THEME`. Without it, new installs get `robbyrussell`, the Oh My Zsh default.
- `plugins` lists plugins that ship with Oh My Zsh. Removing one from the list turns it off on the next apply.
- `customPlugins` clones each repository into `$ZSH_CUSTOM/plugins/<name>` and turns the plugin on. Codify adds them at the end of `plugins=(...)`, after the built-in ones, which is where plugins like zsh-syntax-highlighting need to be. Changing the URL of one clones the new repository in its place.
- `customThemes` clones each repository into `$ZSH_CUSTOM/themes/<name>`. Select it with `theme`, written as `<name>/<theme file>`, for example `powerlevel10k/powerlevel10k`.
- With a powerlevel10k theme, Codify also adds `[[ $TERM_PROGRAM == codify ]] && POWERLEVEL9K_DISABLE_CONFIGURATION_WIZARD=true` before the `source` line. powerlevel10k opens its configuration wizard in the first shell that starts without `~/.p10k.zsh`, and the shells Codify runs commands in can't answer it. Your own terminals still get the wizard. The line goes away when you switch to another theme.
- `updateMode` writes `zstyle ':omz:update' mode auto`, `reminder` or `disabled`.

Typical setup with powerlevel10k, autosuggestions and syntax highlighting:

```json
{
  "type": "oh-my-zsh",
  "theme": "powerlevel10k/powerlevel10k",
  "plugins": ["git", "docker", "z"],
  "customPlugins": [
    { "name": "zsh-autosuggestions", "url": "https://github.com/zsh-users/zsh-autosuggestions" },
    { "name": "zsh-syntax-highlighting", "url": "https://github.com/zsh-users/zsh-syntax-highlighting" }
  ],
  "customThemes": [
    { "name": "powerlevel10k", "url": "https://github.com/romkatv/powerlevel10k" }
  ],
  "updateMode": "reminder"
}
```

Changes show up in terminals you open after the apply. To update the current terminal, run `exec zsh`.

## Destroying

`codify destroy oh-my-zsh` prompts for plugins to turn off or to remove Oh My Zsh entirely. If you choose to remove it, it deletes the Codify block (or the Oh My Zsh lines added by the installer) from `~/.zshrc` and deletes `~/.oh-my-zsh`. Any changes you've made by hand in its `custom` folder are removed too, so copy them somewhere else first if you want to keep them. The rest of your `~/.zshrc` stays as it is.

## Notes

- Codify doesn't change your login shell. zsh is already the default on macOS. On Linux, run `chsh -s $(which zsh)` yourself (it asks for your password), then log out and back in.
- On macOS, git comes with the Xcode Command Line Tools, so Codify adds an [xcode-tools](https://codifycli.com/resources/xcode-tools) resource to the plan if your config doesn't have one.
- Custom plugins and themes are cloned once. Codify doesn't pull new commits on later applies. Oh My Zsh's own updater only updates the main repository.
- Plugins you add to `~/.zshrc` by hand stay on unless they're listed in the config and then removed from it.
- Aliases, `PATH` entries and environment variables can live next to Oh My Zsh with the [alias](https://codifycli.com/resources/alias), [path](https://codifycli.com/resources/path) and [env-var](https://codifycli.com/resources/env-var) resources.
