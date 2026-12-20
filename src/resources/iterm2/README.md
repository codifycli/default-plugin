# iterm2

iTerm2 is a free terminal app for macOS that many developers use in place of Apple's Terminal. It adds split panes, a hotkey window that drops down from the top of the screen, search through everything a command printed, and profiles: saved sets of settings like the font, colors and the folder a new tab opens in.

This resource installs iTerm2 and sets up profiles for you. Getting a profile right by hand means clicking through several settings tabs on every new Mac, and the font needs the right name before icons from a Nerd Font or a Starship prompt show up. Here you list the profiles in your config and pick the one new windows use.

## How it works

iTerm2 is installed with Homebrew (`brew install --cask iterm2`) into `/Applications/iTerm.app`. If it's already there, from the website or otherwise, Codify uses that copy.

Profiles go in iTerm2's Dynamic Profiles folder, in a file of their own: `~/Library/Application Support/iTerm2/DynamicProfiles/codify.json`. iTerm2 picks up changes to that folder while it runs, and never writes to the file itself. Settings a profile doesn't list come from your profile named "Default". Profiles you made in iTerm2's settings aren't touched.

`defaultProfile` sets the profile new windows and tabs use:

```bash
defaults write com.googlecode.iterm2 "Default Bookmark Guid" -string <the profile's id>
```

Codify makes each profile's id from its name, so it stays the same between applies. iTerm2 reads this setting when it starts, so quit and reopen it once.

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

`font` is the font's PostScript name, which is how iTerm2 stores it. You'll find it in Font Book: select the font and open its info (the "i" button). The Nerd Fonts installed by the [nerd-fonts](https://codifycli.com/resources/nerd-fonts) resource are named like `JetBrainsMonoNF-Regular` and `MesloLGSNF-Regular`.

`optionKeyAsMeta` sets both Option keys to iTerm2's "Esc+" mode. On a Mac the Option key types characters like `å` by default, so shortcuts that shells, tmux and Vim expect from an Alt key don't work, and neither does Option+Left to jump back a word.

## Destroying

Destroy removes `codify.json` and uninstalls iTerm2 with Homebrew, which also deletes its settings (Homebrew's `--zap`): your own profiles, colors and key bindings. Export them first from **Settings › Profiles › Other Actions › Save All Profiles as JSON** if you want to keep them. A copy of iTerm2 that wasn't installed with Homebrew stays.

## Notes

- macOS only. On Linux, look at the terminal your desktop comes with, or [tmux](https://codifycli.com/resources/tmux) for split panes.
- For a nicer prompt inside iTerm2, add [starship](https://codifycli.com/resources/starship) or [oh-my-zsh](https://codifycli.com/resources/oh-my-zsh).
