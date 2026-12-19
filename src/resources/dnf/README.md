# dnf

dnf is the package manager of Fedora, RHEL 8 and later, Rocky Linux, AlmaLinux and other modern Red Hat-based Linux distributions. It installs software from your distribution's repositories and keeps it updated.

This resource installs the packages you list with dnf. On older systems that only have yum, use [yum](https://codifycli.com/resources/yum).

## How it works

Codify refreshes the package metadata with `dnf check-update` (unless `update` is `false`) and installs the packages that are missing. Removing a package from the list uninstalls it on the next apply. Other packages on the system aren't affected.

Each entry is either a package name or an object with a `name` and a `version`. Use the exact version string that `dnf list <name>` prints:

```json
[
  {
    "type": "dnf",
    "install": [
      "git",
      { "name": "nginx", "version": "1.20.1-1.el9" }
    ]
  }
]
```

## Destroying

dnf is never removed. `codify destroy dnf` asks which of the listed packages to uninstall instead.

## Notes

- Codify only offers dnf on Fedora, RHEL, CentOS and Amazon Linux, and refuses a config that uses it on another distribution it recognizes. Rocky Linux and AlmaLinux aren't recognized yet, so they aren't checked.
- Installing packages needs root. Codify asks for your password when it needs it.
- On RHEL and CentOS 7 or older, use [yum](https://codifycli.com/resources/yum). On Debian and Ubuntu, use [apt](https://codifycli.com/resources/apt).
