# windows-terminal

Windows Terminal is Microsoft's terminal app for Windows. It opens PowerShell, Command Prompt and your WSL distributions in tabs and panes of one window, with fonts, color schemes and themes. Windows 11 comes with it and uses it as the default terminal; on Windows 10 it is a free install.

This resource installs Windows Terminal when it is missing and sets its default profile, theme, copy on select and the font and colors every profile gets.

## How it works

Codify checks for `wt.exe` and, when it is missing, installs Windows Terminal with winget (`Microsoft.WindowsTerminal`). Set `installApp` to `false` to leave the install to you.

Its settings live in `settings.json`. Codify looks in the folders of the Microsoft Store build, the Preview build and unpackaged installs (Scoop, Chocolatey) under `%LOCALAPPDATA%` and edits the first one it finds. The file can hold comments, so Codify changes only the properties it manages and keeps the rest of the file, comments included. `profileDefaults` goes into `profiles.defaults`, which every profile uses unless it sets its own value.

`defaultProfile` contains the name shown in the tab menu, such as `PowerShell` or `Ubuntu`. Codify writes the profile's GUID when the profile is in the file, and the name otherwise, which Windows Terminal also accepts (profiles for WSL distributions only appear once Windows Terminal has seen them). Windows Terminal reloads the file while it runs, so changes show up immediately.

```json
[
  {
    "type": "windows-terminal",
    "defaultProfile": "Ubuntu",
    "theme": "dark",
    "copyOnSelect": true,
    "profileDefaults": {
      "fontFace": "Cascadia Code",
      "fontSize": 12,
      "colorScheme": "One Half Dark"
    }
  }
]
```

## Destroying

`codify destroy windows-terminal` removes the settings Codify manages from `settings.json`, so Windows Terminal's defaults apply again. Windows Terminal itself stays installed, since Windows 11 comes with it.

## Notes

- Fonts must be installed to be used. Cascadia Code and Cascadia Mono come with Windows Terminal.
- Install PowerShell 7 with [winget](https://codifycli.com/resources/winget) (`Microsoft.PowerShell`) to get its profile.
