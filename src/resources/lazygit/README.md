# lazygit

Git is the program that tracks changes to your code. It's powerful, but its commands are hard to remember: staging part of a file, rewording an old commit or untangling a merge conflict each require a different incantation. [lazygit](https://github.com/jesseduffield/lazygit) gives you a full screen view of Git inside your terminal, with your changed files, branches, commits and stashes in panels next to each other. Single keys let you do the work: space stages a file or a single line, `c` commits, `P` pushes, `i` starts an interactive rebase. It's one of the most popular Git tools on GitHub, and for people who never got comfortable with Git on the command line it's often the easiest way in.

This resource installs lazygit and merges your settings into its `config.yml`.

## How it works

```json
{
  "type": "lazygit",
  "config": {
    "gui": { "nerdFontsVersion": "3", "showFileTree": true },
    "os": { "editPreset": "vscode" },
    "git": { "autoFetch": false }
  }
}
```

Installation depends on your system:

| System | Command |
|---|---|
| macOS | `brew install lazygit` |
| Arch, Manjaro, EndeavourOS | `sudo pacman -S lazygit` |
| Debian, Ubuntu, Fedora and the rest | The newest release archive from [GitHub](https://github.com/jesseduffield/lazygit/releases), unpacked into `/usr/local/bin/lazygit` |

For most Debian, Ubuntu and Fedora releases lazygit is not packaged, so the lazygit README tells you to download the release there. By hand that is:

```bash
curl -Lo lazygit.tar.gz https://github.com/jesseduffield/lazygit/releases/download/v0.57.0/lazygit_0.57.0_linux_x86_64.tar.gz
tar -xzf lazygit.tar.gz lazygit
sudo install -m 755 lazygit /usr/local/bin/lazygit
```

Codify reads the latest release page to get the version number. If `lazygit` already runs in your terminal, it does not reinstall it, and just writes the settings.

`config` is shaped like lazygit's [config file](https://github.com/jesseduffield/lazygit/blob/master/docs/Config.md). Codify finds that file by running `lazygit --print-config-dir`, which resolves to `~/.config/lazygit/config.yml` on Linux, `~/Library/Application Support/lazygit/config.yml` on a Mac, or under `$XDG_CONFIG_HOME` if you set it. It merges in the settings, leaving your comments and the settings you didn't list alone. The config above writes:

```yaml
gui:
  nerdFontsVersion: "3"
  showFileTree: true
os:
  editPreset: vscode
git:
  autoFetch: false
```

The next plan only compares the settings in your config. If you take a setting out of your config, it's no longer managed and is left in the file as it is. Lists (like `customCommands`) are written as a whole.

A few settings worth knowing:

- `os.editPreset` picks the editor that `e` opens a file in: `vscode`, `nvim`, `vim`, `nano`, `zed`, `sublime` and more.
- `gui.nerdFontsVersion: "3"` shows file icons. It needs a [Nerd Font](https://codifycli.com/resources/nerd-fonts) in your terminal, or the icons show up as boxes.
- `git.autoFetch: false` stops lazygit from running `git fetch` in the background every minute, which helps when your remote asks for a password.

## Destroying

Codify removes the settings in your config from `config.yml` (and the file itself if nothing else is left in it), then uninstalls lazygit with Homebrew on a Mac and pacman on Arch, or deletes `/usr/local/bin/lazygit`. If lazygit was installed somewhere else by your package manager or `go install`, it is left alone and Codify tells you where it is.

## Notes

- lazygit runs your own `git`, so it uses the name, email, SSH keys and signing settings you already have. On Linux, Codify installs [git](https://codifycli.com/resources/git) first if it's missing.
- Start it with `lazygit` inside any Git repository. Press `?` for the keys of the panel you're in.
