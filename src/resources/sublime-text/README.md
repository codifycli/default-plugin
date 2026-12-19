# sublime-text

[Sublime Text](https://www.sublimetext.com) is a text and code editor known for opening large files and projects instantly. It has multiple cursors, a command palette and "Goto Anything" for jumping between files and symbols. Its features come from packages, which most people install with [Package Control](https://packagecontrol.io), the community package manager. Settings live in JSON files rather than a settings screen.

This resource installs Sublime Text, the packages you list and the settings you set in `Preferences.sublime-settings`.

## How it works

On macOS, Codify installs the `sublime-text` Homebrew cask, which also links the `subl` command. On Debian and Ubuntu it adds Sublime HQ's apt repository and signing key (`/etc/apt/sources.list.d/sublime-text.sources`); on Fedora, RHEL and CentOS it adds their rpm repository (`/etc/yum.repos.d/sublime-text.repo`); on Arch and Arch-based distributions it trusts their signing key with `pacman-key` and adds a `[sublime-text]` section to `/etc/pacman.conf`. Then it installs the `sublime-text` package, so updates come with your normal system updates.

`packages` are installed through Package Control. Codify installs Package Control if it's missing and writes the packages to the `installed_packages` list in `Packages/User/Package Control.sublime-settings`. Package Control installs any package in that list the next time Sublime Text starts, so open it once after the apply. That list is also what Codify reads to see what's installed. Removing a package from your config removes it from the list, and Package Control uninstalls it on the next start. Packages you installed yourself from the command palette stay.

`settings` are merged into `Packages/User/Preferences.sublime-settings`. Only the keys you list are changed. Sublime Text allows comments and trailing commas in that file; Codify reads them, but comments are lost when it writes the file.

The settings folder is `~/Library/Application Support/Sublime Text` on macOS and `~/.config/sublime-text` on Linux.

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

Package names are the ones on packagecontrol.io, spaces and capitals included (`A File Icon`).

## Destroying

`codify destroy sublime-text` asks which packages to remove, or whether to remove Sublime Text itself. On macOS, Homebrew removes the app and its settings folder, with your packages and settings. On Linux, the package and the repository Codify added are removed, and `~/.config/sublime-text` stays.

## Notes

- Sublime Text is paid software with an unlimited evaluation. Codify doesn't enter a license; use Help › Enter License.
- On macOS, Codify adds a [homebrew](https://codifycli.com/resources/homebrew) resource to the plan if your config doesn't have one.
- Adding the Linux repositories and installing the package need sudo.
- For VS Code instead, see [vscode](https://codifycli.com/resources/vscode).
