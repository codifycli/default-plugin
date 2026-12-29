A terminal is the window you type commands into. All computers have one, but they're usually plain: small text, few colors, hard to find tabs or split windows. kitty is a free terminal app for macOS and Linux that uses your graphics card to draw text, so it stays fast even if a command prints thousands of lines. It comes with tabs and split windows, and all of its settings are in one text file, `kitty.conf`.

This template installs kitty with a color theme, a readable font at a size of your choosing and a few small fixes. It prompts you for the theme, font and font size, and whether you want to add the Starship prompt.

### What it does

1. **Install the font** if you picked JetBrains Mono. It comes from [Nerd Fonts](https://www.nerdfonts.com), a set of coding fonts with icons added, and goes in `~/Library/Fonts` on a Mac or `~/.local/share/fonts/NerdFonts` on Linux (`~` is your home folder).

2. **Installs kitty.** On a Mac that's Homebrew, which puts it in `/Applications/kitty.app`:
   ```bash
   brew install --cask kitty
   ```
   On Linux, Codify runs kitty's own installer, since the version in most distributions is old. It puts kitty in `~/.local/kitty.app`, links the `kitty` and `kitten` commands into `/usr/local/bin` (this asks for your password) and adds kitty to your app launcher:
   ```bash
   curl -L https://sw.kovidgoyal.net/kitty/installer.sh | sh /dev/stdin launch=n
   sudo ln -sf ~/.local/kitty.app/bin/kitty ~/.local/kitty.app/bin/kitten /usr/local/bin/
   cp ~/.local/kitty.app/share/applications/kitty*.desktop ~/.local/share/applications/
   ```
   A kitty you already have is used as it is.

3. **Save the theme's colors** to `~/.config/kitty/codify-theme.conf`. kitty keeps a collection of a few hundred themes, and its `kitten themes` command downloads it and prints the one you picked:
   ```bash
   kitten themes --dump-theme "Catppuccin-Mocha" > ~/.config/kitty/codify-theme.conf
   ```
   Skipped if you picked None.

4. **Write the settings** in a marked block at the end of `~/.config/kitty/kitty.conf`. Lines you wrote yourself stay, and kitty uses the last value it reads, so the block wins. With the defaults it holds:
   ```conf
   # >>> codify kitty >>>
   # theme: Catppuccin-Mocha
   include codify-theme.conf
   font_family JetBrainsMono Nerd Font
   font_size 14
   window_padding_width 6
   cursor_shape beam
   tab_bar_style powerline
   enable_audio_bell no
   # extraConfig
   map kitty_mod+enter new_window_with_cwd
   map kitty_mod+t new_tab_with_cwd
   # <<< codify kitty <<<
   ```
   That's a little space around the text, a thin bar for the cursor, tabs drawn as arrows, no beep, and Ctrl+Shift+T and Ctrl+Shift+Enter opening a new tab or window in the folder you're already in. kitty windows that are open reload the file right away.

5. **Add the Starship prompt**, if you asked for it, with its Tokyo Night look when you have the Nerd Font, or a plain text one without it ([starship](https://codifycli.com/resources/starship) has the details). It's written to `~/.config/starship.toml` and turned on at the end of `~/.zshrc` or `~/.bashrc`.

### Uninstalling

With `codify uninstall @codify/kitty`, Codify removes its block from `kitty.conf` (and the file, if nothing else was in it), the theme file and kitty itself: the Homebrew cask on a Mac, and on Linux `~/.local/kitty.app`, the two links and the launcher entries. If the template added the font and Starship, they are removed as well. A kitty installed from your Linux package manager is left alone.
