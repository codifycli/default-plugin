# apt

Installs packages with apt on Debian, Ubuntu and other Debian-based distributions.

## How it works

Codify runs `apt-get update` (unless `update` is `false`) and then `apt-get install -y` for the packages that are missing. Removing a package from the list removes it from the system on the next apply with `apt-get auto-remove`. Packages installed outside of Codify are never touched.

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

- Installing and removing packages needs root. Codify asks for your password when it needs it.
- Package names must exist in your configured repositories. `apt-cache search <name>` finds packages and `apt-cache policy <name>` lists the versions you can pin.
- For Fedora and Red Hat-based systems, use [dnf](../dnf/README.md) or [yum](../yum/README.md).
