# pacman

pacman is the package manager of Arch Linux and the distributions built on it, like Manjaro, EndeavourOS and CachyOS. It installs software from the official repositories and upgrades the whole system with one command.

This resource installs the packages you list with pacman.

## How it works

Codify runs `pacman -Syu --needed --noconfirm` with the packages that are missing. That syncs the package databases, upgrades the system and installs them in one go, which is the way Arch expects packages to be installed: syncing without upgrading and then installing (a partial upgrade) can leave a package linked against libraries the system doesn't have yet. Set `update` to `false` to install with `pacman -S` against the databases already on disk, if you'd rather choose when the system is upgraded.

Removing a package from the list uninstalls it on the next apply with `pacman -Rs`, along with the dependencies nothing else needs. If you changed one of its config files, pacman keeps your copy as a `.pacsave` file. Packages that were never in the list stay as they are.

```json
[
  {
    "type": "pacman",
    "install": ["base-devel", "git", "ripgrep", "fzf"]
  }
]
```

pacman always installs the version that's in the repositories, so there's no way to pin one. Package groups and meta packages like `base-devel` work like any other name.

## Destroying

pacman is part of the system and is never removed. `codify destroy pacman` asks which of the listed packages to uninstall instead.

## Notes

- Installing and removing packages needs root. Codify asks for your password when it needs it.
- Only the official repositories (core, extra, multilib) are covered. AUR packages need an AUR helper like `yay` or `paru` and aren't supported yet.
- If another package manager (pamac, octopi, a second pacman) holds the database lock, Codify waits and tries again a few times. A stale lock left by a crash has to be removed by hand: `sudo rm /var/lib/pacman/db.lck`.
- `pacman -Ss <name>` searches the repositories and `pacman -Qi <name>` shows what's installed.
- For Debian and Ubuntu use [apt](https://codifycli.com/resources/apt), for Fedora and Red Hat-based systems [dnf](https://codifycli.com/resources/dnf).
