The prompt is the bit of text your terminal shows before you type a command. Out of the box it says little more than your user name. Starship replaces it with one that shows the folder you're in, the git branch and whether it has changes, the version of the language your project uses, and how long the last command took. It works in zsh and bash, on macOS and Linux.

Most Starship looks use small icons, and those only show up with a Nerd Font: a programming font with thousands of icons added. Without one you get empty boxes, which is where most people get stuck.

This template installs Starship with a ready made look and the Nerd Font to go with it. It asks which look and which font you want, and whether to add command suggestions and syntax highlighting in zsh.

### What it does

1. **Installs Oh My Zsh with two plugins**, if you asked for them: zsh-autosuggestions, which suggests the rest of a command from your history in grey (press → to accept it), and zsh-syntax-highlighting, which colors a command green when it exists and red when it doesn't. Oh My Zsh is cloned into `~/.oh-my-zsh` and the plugins into its `custom/plugins` folder. Codify adds a marked block at the top of `~/.zshrc` and leaves the rest of the file alone. This only works when zsh is your shell, the default on macOS.

2. **Installs the Nerd Font** you picked (JetBrains Mono unless you chose another) from the newest release on [github.com/ryanoasis/nerd-fonts](https://github.com/ryanoasis/nerd-fonts). On a Mac the font files go into `~/Library/Fonts`. On Linux they go into `~/.local/share/fonts/NerdFonts/<font>`, and Codify runs `fc-cache` so apps see them.

3. **Installs Starship**, with Homebrew on macOS, pacman on Arch and the official release from GitHub into `/usr/local/bin` on other Linux systems.
   ```bash
   brew install starship
   ```

4. **Turns it on** by adding one line at the end of `~/.zshrc` or `~/.bashrc`. It goes last so it wins over an Oh My Zsh theme.
   ```bash
   eval "$(starship init zsh)"
   ```

5. **Applies the look** you picked (Tokyo Night, Pastel Powerline, Gruvbox Rainbow or Plain text) by writing Starship's preset to `~/.config/starship.toml`. If you already had a `starship.toml`, it's copied to `starship.toml.bak` first. Picking None keeps Starship's own default look.
   ```bash
   starship preset tokyo-night -o ~/.config/starship.toml
   ```

### After you apply

Installing a font doesn't switch your terminal to it. Pick the font ending in "Nerd Font Mono" (for example JetBrainsMono Nerd Font Mono) in your terminal's settings: Settings › Profiles › Text in Terminal or iTerm2, Preferences › your profile › Custom font in GNOME Terminal. Then open a new window.

### Uninstalling

`codify uninstall @codify/starship-prompt` removes the Starship line from your startup file and uninstalls Starship, deletes the fonts Codify installed, and removes Oh My Zsh with its plugins if you added them (anything you put in its `custom` folder by hand goes too). `~/.config/starship.toml` stays, in case you come back.
