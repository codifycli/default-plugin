# yum

yum is the package manager of older Red Hat-based Linux distributions: RHEL 7, CentOS 7 and Amazon Linux 2. It installs software from your distribution's repositories.

This resource installs the packages you list with yum. Newer distributions use [dnf](https://codifycli.com/resources/dnf) instead.

## How it works

Codify refreshes the package metadata with `yum check-update` (unless `update` is `false`) and installs the packages that are missing. Removing a package from the list uninstalls it on the next apply. Packages you never listed stay installed.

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

- Codify only offers yum on Fedora, RHEL, CentOS and Amazon Linux, and refuses a config that uses it on another distribution it recognizes. Rocky Linux and AlmaLinux aren't recognized yet, so they aren't checked.
- Installing packages needs root. Codify asks for your password when it needs it.
- On Fedora and RHEL 8 or later, use [dnf](https://codifycli.com/resources/dnf), which replaced yum. On Debian and Ubuntu, use [apt](https://codifycli.com/resources/apt).
