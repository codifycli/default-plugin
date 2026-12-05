# dnf

Installs packages with dnf on Fedora, RHEL 8 and later, Rocky Linux, AlmaLinux and other modern Red Hat-based distributions.

## How it works

Codify refreshes the package metadata with `dnf check-update` (unless `update` is `false`) and installs the packages that are missing. Removing a package from the list uninstalls it on the next apply. Packages installed outside of Codify are left alone.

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

- Installing packages needs root. Codify asks for your password when it needs it.
- On RHEL and CentOS 7 or older, use [yum](../yum/README.md). On Debian and Ubuntu, use [apt](../apt/README.md).
