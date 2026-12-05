# yum

Installs packages with yum on RHEL, CentOS 7, Amazon Linux and other Red Hat-based distributions that don't ship dnf.

## How it works

Codify refreshes the package metadata with `yum check-update` (unless `update` is `false`) and installs the packages that are missing. Removing a package from the list uninstalls it on the next apply. Packages installed outside of Codify are left alone.

Each entry is either a package name or an object with a `name` and a `version`. Use the exact version string that `yum list <name>` prints:

```json
[
  {
    "type": "yum",
    "install": [
      "git",
      { "name": "nginx", "version": "1.12.2-3.el7" }
    ]
  }
]
```

## Destroying

yum is never removed. `codify destroy yum` asks which of the listed packages to uninstall instead.

## Notes

- Installing packages needs root. Codify asks for your password when it needs it.
- On Fedora and RHEL 8 or later, use [dnf](../dnf/README.md), which replaced yum. On Debian and Ubuntu, use [apt](../apt/README.md).
