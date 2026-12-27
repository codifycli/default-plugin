# pacman

pacman is the package manager for Arch Linux and its derivatives, such as CachyOS, EndeavourOS and Manjaro. It can install packages from the official repositories and update the entire system with one command.

This resource installs packages using pacman.

## How it works

To install packages, Codify runs `pacman -Syu --needed --noconfirm` with the missing packages. This syncs the package databases, upgrades the system and installs the packages in one go, which is the way Arch expects packages to be installed. Syncing without upgrading and then installing (a partial upgrade) can leave a package linked against libraries the system doesn't yet have. If you'd prefer to choose when the system is upgraded, set `update` to `false` to install with `pacman -S` against the databases on disk.

When a package is removed from the list, `pacman -Rs` is used on the next apply to remove the package and the dependencies that are no longer required. If the package's config file was modified, pacman will keep a `.pacsave` copy. Packages that were never in the list are not touched.

```json
[
  {
    "type": "pacman",
    "install": ["base-devel", "git", "ripgrep", "fzf"]
  }
]
```

There is no way to pin a version with pacman as it always installs the version from the repositories. Package groups and meta packages like `base-devel` are treated like any other name.

## Destroying

pacman is a part of the system and is not removed. `codify destroy pacman` prompts for which of the listed packages to uninstall.

## Notes

- Installing and removing packages needs root. Codify asks for your password when it needs it.
- Only the official repositories (core, extra, multilib) are covered. AUR packages need an AUR helper like `yay` or `paru` and aren't supported yet.
- If another package manager (pamac, octopi, a second pacman) holds the database lock, Codify waits and tries again a few times. A stale lock left by a crash has to be removed by hand: `sudo rm /var/lib/pacman/db.lck`.
- `pacman -Ss <name>` searches the repositories and `pacman -Qi <name>` shows what's installed.
- For Debian and Ubuntu use [apt](https://codifycli.com/resources/apt), for Fedora and Red Hat-based systems [dnf](https://codifycli.com/resources/dnf).
