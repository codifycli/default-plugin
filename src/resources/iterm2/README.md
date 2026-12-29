# iterm2

iTerm2 is a free terminal app for macOS that many developers use instead of Apple's Terminal. It has split panes, a hotkey window that drops down from the top of the screen, search through everything a command printed, and profiles: saved sets of settings like the font, colors and the folder a new tab opens in.

This resource installs iTerm2 and creates profiles. Creating a profile by hand requires clicking through several settings tabs on every new Mac, and the font has to have the right name for a Starship prompt or icons from a Nerd Font to show up. Here you list the profiles in your config and choose which one is used for new windows.

## How it works

Homebrew installs iTerm2 (`brew install --cask iterm2`) into `/Applications/iTerm.app`. If you already have iTerm2 installed from the website or otherwise, Codify will use that copy.

Profiles go in iTerm2's Dynamic Profiles folder, in a file of their own: `~/Library/Application Support/iTerm2/DynamicProfiles/codify.json`. iTerm2 watches that folder for changes while it runs and never writes to the file. Any settings that a profile doesn't list are inherited from the profile named "Default". Profiles you made in iTerm2's settings are not touched.

`defaultProfile` sets the profile that new windows and tabs use:

```bash
defaults write com.googlecode.iterm2 "Default Bookmark Guid" -string <the profile's id>
```

Codify generates a profile's id from its name so it is the same between applies. iTerm2 reads this setting at startup, so you need to quit and reopen it once.

```json
{
  "type": "iterm2",
  "profiles": [
    {
      "name": "Dev",
      "font": "JetBrainsMonoNF-Regular",
      "fontSize": 14,
      "workingDirectory": "~/projects",
      "optionKeyAsMeta": true,
      "unlimitedScrollback": true
    }
  ],
  "defaultProfile": "Dev"
}
```

That profile writes this to `codify.json`:

```json
{
  "Profiles": [
    {
      "Name": "Dev",
      "Guid": "...",
      "Dynamic Profile Parent Name": "Default",
      "Normal Font": "JetBrainsMonoNF-Regular 14",
      "Custom Directory": "Yes",
      "Working Directory": "~/projects",
      "Option Key Sends": 2,
      "Right Option Key Sends": 2,
      "Unlimited Scrollback": true
    }
  ]
}
```

`font` is the PostScript name of the font, which is how iTerm2 stores it. You can find it in Font Book, by selecting the font and opening its info (the "i" button). The [nerd-fonts](https://codifycli.com/resources/nerd-fonts) resource installs Nerd Fonts with names like `JetBrainsMonoNF-Regular` and `MesloLGSNF-Regular`.

`optionKeyAsMeta` sets both Option keys to iTerm2's "Esc+" mode. By default, the Mac's Option key types characters like `å`, which prevents shortcuts expected by shells, tmux and Vim from an Alt key, and also Option+Left to jump back a word.

## Destroying

Destroy removes `codify.json` and uninstalls iTerm2 with Homebrew. This also deletes iTerm2's settings (Homebrew's `--zap`): your own profiles, colors and key bindings. If you want to keep these, export them first via **Settings › Profiles › Other Actions › Save All Profiles as JSON**. A copy of iTerm2 that wasn't installed with Homebrew stays.

## Notes

- macOS only. On Linux, look at the terminal your desktop comes with, or [tmux](https://codifycli.com/resources/tmux) for split panes.
- For a nicer prompt inside iTerm2, add [starship](https://codifycli.com/resources/starship) or [oh-my-zsh](https://codifycli.com/resources/oh-my-zsh).
