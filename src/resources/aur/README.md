# aur

The AUR (Arch User Repository) is a collection of build scripts that Arch Linux users share with each other. Each package is a `PKGBUILD`: a shell script that says where to download a program and how to build and package it. A lot of popular software is only there, like Microsoft's VS Code build, Google Chrome, Spotify and Slack. Nobody reviews these scripts before they're published, so installing an AUR package means running a stranger's script on your machine. AUR helpers like yay and paru download, build and install the packages for you.

This resource installs the AUR packages you list with yay or paru, and installs the helper first if it's missing.

## How it works

If the helper isn't installed, Codify installs `base-devel` and `git` with pacman, clones `yay-bin` (or `paru-bin`) from the AUR, builds it with `makepkg` as you and installs the result with `pacman -U`. These are the prebuilt versions of the helpers, so nothing has to be compiled.

Then it runs the helper with the packages that are missing:

```sh
yay -S --needed --noconfirm --sudoloop --answerdiff None --answerclean None --removemake <packages>
```

The helper answers its own questions and skips showing you the `PKGBUILD` diffs, so read the scripts of new packages on aur.archlinux.org before you add them. It runs `sudo` itself to install what it built, so it may ask for your password in the terminal while Codify is applying.

```json
[
  {
    "type": "aur",
    "helper": "yay",
    "install": ["visual-studio-code-bin", "google-chrome", "spotify"]
  }
]
```

Removing a package from the list uninstalls it with `pacman -Rns` on the next apply. AUR packages you installed by hand stay as they are. Codify finds installed AUR packages with `pacman -Qqm`, which lists every package that isn't from one of your repositories.

Packages ending in `-bin` repackage the upstream release and install in seconds. The others build from source, which can take a long time and pull in compilers.

## Destroying

`codify destroy aur` asks which of the listed packages to uninstall, or whether to remove the helper too. Removing the helper doesn't touch the packages it installed.

## Notes

- Only for Arch Linux and Arch-based distributions like Manjaro, EndeavourOS and CachyOS.
- Run Codify as your normal user. `makepkg` refuses to run as root.
- When a template installs AUR packages, Codify asks you to approve them first, like it does for commands.
- An AUR package can break after an Arch update until its maintainer fixes it. The comments on its aur.archlinux.org page usually say what to do.
- Use [pacman](https://codifycli.com/resources/pacman) for anything that's in the official repositories: those packages are built and signed by Arch's maintainers.
