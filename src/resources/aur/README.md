# aur

The AUR (Arch User Repository) is a collection of build scripts for software that Arch Linux users share with each other. Each package is a `PKGBUILD`: a shell script that says where to download a program and how to build and package it. A lot of popular software is only there, like Microsoft's VS Code build, Google Chrome, Spotify and Slack. These scripts are not reviewed before they're published, so installing an AUR package means running a stranger's script on your machine. AUR helpers like yay and paru download, build and install the packages for you.

This resource installs AUR packages listed by name using yay or paru, and installs the helper first if it's missing.

## How it works

When the helper is not installed, Codify uses pacman to install `base-devel` and `git`, clones `yay-bin` (or `paru-bin`) from the AUR, uses `makepkg` to build it as you, and installs the result with `pacman -U`. This uses the prebuilt versions of the helpers, so no compiling is required.

Next it runs the helper with the missing packages:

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

Removing a package from the list uninstalls it with `pacman -Rns` at the next apply. Packages from AUR that you installed by hand will not be touched. Codify uses `pacman -Qqm` to find installed AUR packages, which lists all packages not from one of your repositories.

The `-bin` packages are repackaged versions of the upstream release. These install in seconds. Other packages are built from source, which might take a long time and involve installing compilers.

## Destroying

`codify destroy aur` prompts you to select which of the listed packages to uninstall, or whether to remove the helper too. Removing the helper will not uninstall the packages it installed.

## Notes

- Only for Arch Linux and Arch-based distributions like Manjaro, EndeavourOS and CachyOS.
- Run Codify as your normal user. `makepkg` refuses to run as root.
- When a template installs AUR packages, Codify asks you to approve them first, like it does for commands.
- An AUR package can break after an Arch update until its maintainer fixes it. The comments on its aur.archlinux.org page usually say what to do.
- Use [pacman](https://codifycli.com/resources/pacman) for anything that's in the official repositories: those packages are built and signed by Arch's maintainers.
