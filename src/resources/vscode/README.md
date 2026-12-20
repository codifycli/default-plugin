# vscode

[Visual Studio Code](https://code.visualstudio.com) is Microsoft's free code editor and one of the most used editors today. Most of what makes it good for a language, like syntax support, linting and debugging, comes from extensions.

This resource installs VS Code and manages its extensions and user settings. Part of the [Visual Studio Code group](https://codifycli.com/resources/groups/vscode).

## How it works

On macOS, Codify downloads VS Code into `directory` (`/Applications` by default) and adds the `code` command to your PATH. On Linux, it installs Microsoft's `.deb` package on Debian and Ubuntu, or the `code` package from Microsoft's repository on Fedora and RHEL. On Arch and Arch-based distributions it unpacks Microsoft's tarball into `/opt/visual-studio-code`, links `code` into `/usr/local/bin` and adds a launcher entry, the same layout as the `visual-studio-code-bin` AUR package. Arch's own `code` package is Code - OSS, which can't use Microsoft's extension marketplace.

On Windows, Codify installs VS Code with winget (`Microsoft.VisualStudioCode`, the installer for your user, which puts it in `%LOCALAPPDATA%\Programs\Microsoft VS Code` and adds `code` to your Path). An install for every user in `Program Files` counts as installed too. `directory` is only used on macOS.

- `extensions` are installed by ID with `code --install-extension`. The ID is shown on each extension's Marketplace page, for example `ms-python.python`. Removing an extension from the list uninstalls it on the next apply.
- `settings` are merged into your user `settings.json` (`~/Library/Application Support/Code/User` on macOS, `~/.config/Code/User` on Linux, `%APPDATA%\Code\User` on Windows). Only the keys you declare are written; settings you change in the editor stay.

```json
[
  {
    "type": "vscode",
    "extensions": ["esbenp.prettier-vscode", "dbaeumer.vscode-eslint", "eamodio.gitlens"],
    "settings": {
      "editor.formatOnSave": true,
      "editor.defaultFormatter": "esbenp.prettier-vscode",
      "files.trimTrailingWhitespace": true
    }
  }
]
```

## Destroying

Destroying uninstalls VS Code. On Linux it also deletes `~/.config/Code` and `~/.vscode`, which hold your settings and extensions. On Windows it runs `winget uninstall` and deletes `%APPDATA%\Code` and `%USERPROFILE%\.vscode`.

## Notes

- On Windows with WSL, Codify sends a resource that runs on Linux too to WSL unless you say otherwise. VS Code belongs on Windows, so add `"target": "windows"` to it there. Its [WSL extension](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-wsl) (`ms-vscode-remote.remote-wsl`) opens folders inside WSL from the Windows app.
- To keep extensions in separate lists, for example one per language, use [vscode-extensions](https://codifycli.com/resources/vscode-extensions) alongside this resource.
- [cursor](https://codifycli.com/resources/cursor) manages Cursor, which uses the same extension IDs and settings keys.
