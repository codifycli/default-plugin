# apt

apt is the package manager of Debian, Ubuntu and other Debian-based Linux distributions. It downloads software from your distribution's repositories and keeps it updated, the same as running `sudo apt-get install` yourself.

This resource installs the packages you list with apt.

## How it works

Codify runs `apt-get update` (unless `update` is `false`) and then `apt-get install -y` for the packages that are missing. Removing a package from the list removes it from the system on the next apply with `apt-get auto-remove`. Packages that were never in the list stay as they are.

To pin a version, use apt's `name=version` syntax. Wildcards work, so `nodejs=20.*` installs the newest 20.x release available in your repositories:

```json
[
  {
    "type": "apt",
    "install": ["curl", "build-essential", "nodejs=20.*"]
  }
]
```

## Destroying

apt itself is part of the operating system and is never removed. `codify destroy apt` asks which of the listed packages to uninstall instead.

## Notes

- Codify only offers apt on Debian, Ubuntu, Linux Mint, Pop!_OS, elementary OS and Kali, and refuses a config that uses it on another distribution it recognizes. Distributions it doesn't recognize aren't checked.
- Installing and removing packages needs root. Codify asks for your password when it needs it.
- Package names must exist in your configured repositories. `apt-cache search <name>` finds packages and `apt-cache policy <name>` lists the versions you can pin.
- For Fedora and Red Hat-based systems, use [dnf](https://codifycli.com/resources/dnf) or [yum](https://codifycli.com/resources/yum).
