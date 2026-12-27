# sublime-text

[Sublime Text](https://www.sublimetext.com) is a text and code editor that opens large files and projects instantly. It features multiple cursors, a command palette and "Goto Anything" for navigating files and symbols. Its functionality is provided by packages, which are commonly installed using [Package Control](https://packagecontrol.io), the community package manager. Its settings are stored in JSON files, instead of a settings screen.

This resource installs Sublime Text, the packages you list and the settings you set in `Preferences.sublime-settings`.

## How it works

Codify installs the `sublime-text` Homebrew cask on macOS (which also links the `subl` command). On Debian and Ubuntu, Codify adds Sublime HQ's apt repository and signing key (`/etc/apt/sources.list.d/sublime-text.sources`). On Fedora, RHEL and CentOS, Codify adds their rpm repository (`/etc/yum.repos.d/sublime-text.repo`). On Arch and Arch-based distributions, Codify uses `pacman-key` to trust Sublime HQ's signing key and adds a `[sublime-text]` section to `/etc/pacman.conf`. Finally, Codify installs the `sublime-text` package, so it will also be updated along with your normal system updates.

Codify installs `packages` via Package Control. It installs Package Control if it's not installed, then writes the packages to the `installed_packages` list in `Packages/User/Package Control.sublime-settings`. Package Control will install any packages in that list the next time Sublime Text starts, so you'll need to open Sublime Text once after the apply. Codify reads that list to determine what packages are installed. If you remove a package from your config, Codify will remove it from the list, and Package Control will uninstall it the next time Sublime Text starts. Packages installed manually from the command palette will not be removed.

`settings` are merged into `Packages/User/Preferences.sublime-settings`. Only the keys you list are changed. Sublime Text allows comments and trailing commas in that file. Codify reads them, but comments are lost when it writes the file.

On macOS, the settings folder is `~/Library/Application Support/Sublime Text`. On Linux, it is `~/.config/sublime-text`.

```json
{
  "type": "sublime-text",
  "packages": ["LSP", "LSP-typescript", "GitGutter", "A File Icon"],
  "settings": {
    "font_size": 14,
    "tab_size": 2,
    "translate_tabs_to_spaces": true,
    "ignored_packages": ["Vintage"]
  }
}
```

Use the package names as they appear on packagecontrol.io, including capitals and spaces (`A File Icon`).

## Destroying

When you run `codify destroy sublime-text`, Codify asks if you want to remove any of the packages you've installed or Sublime Text itself. On macOS, Homebrew removes Sublime Text and its settings folder, including your packages and settings. On Linux, it removes the package and the repository Codify added, and it leaves `~/.config/sublime-text` in place.

## Notes

- Sublime Text is paid software with an unlimited evaluation. Codify doesn't enter a license. Use Help › Enter License.
- On macOS, Codify adds a [homebrew](https://codifycli.com/resources/homebrew) resource to the plan if your config doesn't have one.
- Adding the Linux repositories and installing the package need sudo.
- For VS Code instead, see [vscode](https://codifycli.com/resources/vscode).
