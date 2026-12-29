iTerm2 is a free terminal app for the Mac, used by a lot of developers instead of Apple's Terminal. It can split a window into panes, search everything a command printed, keep a profile of settings for each kind of work, and much more. By default, though, it uses a small font, and the Option key types characters like `å` instead of acting as Alt, so Option+Left doesn't jump back a word.

This template installs iTerm2 with a default profile that fixes the two issues above. It asks you to pick your font (a Nerd Font, which is a coding font with icons added), the font size, whether the Option keys should act as Alt, and whether to add the Starship prompt.

### What it does

1. **Install the font** you picked, JetBrains Mono or Meslo from [Nerd Fonts](https://www.nerdfonts.com). The files go in `~/Library/Fonts` (`~` is your home folder), where every Mac app can use them. This step is skipped if you picked None.

2. **Install iTerm2** with Homebrew into `/Applications/iTerm.app`. If you already have iTerm2, it is used as it is.
   ```bash
   brew install --cask iterm2
   ```

3. **Add a profile called Codify** to iTerm2's Dynamic Profiles folder, in a file of its own. iTerm2 reads that folder by itself, and your other profiles aren't touched. With JetBrains Mono at size 14 and Option as Alt, `~/Library/Application Support/iTerm2/DynamicProfiles/codify.json` holds:
   ```json
   {
     "Profiles": [
       {
         "Name": "Codify",
         "Guid": "...",
         "Dynamic Profile Parent Name": "Default",
         "Normal Font": "JetBrainsMonoNF-Regular 14",
         "Option Key Sends": 2,
         "Right Option Key Sends": 2,
         "Unlimited Scrollback": true
       }
     ]
   }
   ```
   Everything the profile doesn't set, like the colors, comes from your profile called Default. Unlimited scrollback means iTerm2 keeps all of a long command's output instead of the last 1,000 lines. With Meslo the font is `MesloLGSNF-Regular`, and without a Nerd Font it's `Menlo-Regular`.

4. **Set Codify as the default profile** for new windows and tabs. iTerm2 reads this when it starts, so quit it and open it again if it was running.
   ```bash
   defaults write com.googlecode.iterm2 "Default Bookmark Guid" -string <the Codify profile's Guid>
   ```

5. **Add the Starship prompt** if you said yes. Starship shows the folder, git branch and the versions of the languages a project uses in front of your cursor. With a Nerd Font it uses the Tokyo Night look and its icons, and without one it uses the plain text look. Codify writes the look to `~/.config/starship.toml` and adds Starship's start line to the end of your `.zshrc`.
   ```bash
   brew install starship
   starship preset tokyo-night -o ~/.config/starship.toml
   echo 'eval "$(starship init zsh)"' >> ~/.zshrc
   ```

### Uninstalling

Run `codify uninstall @codify/iterm2` to remove the Codify profile and uninstall iTerm2 using Homebrew. This will also delete iTerm2's settings, including any profiles you have created. If you want to keep them, save them from **Settings › Profiles › Other Actions › Save All Profiles as JSON**. The font and Starship are also removed, along with Starship's line in your `.zshrc`.
