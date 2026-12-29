# pipx

There are lots of handy programs written in Python and published on PyPI, like Poetry, Ansible, black, httpie, pre-commit. If you install them with `pip install`, they all get installed in one shared Python, and if two tools want different versions of the same library, they break each other. Newer versions of Ubuntu, Debian and Fedora also refuse to let you use `pip install` outside a virtual environment, giving you an `externally-managed-environment` error. [pipx](https://pipx.pypa.io) is the solution recommended by the Python packaging team: it gives every app its own private virtual environment and puts only the app's commands on your `PATH`.

This resource installs pipx, adds its bin folder to your `PATH` and installs apps that you list.

## How it works

Codify installs pipx via Homebrew on macOS and your package manager on Linux (`pipx` on apt and dnf, `python-pipx` on pacman). It then adds pipx's bin folder (`~/.local/bin` unless you set `PIPX_BIN_DIR`) to your shell startup file, just as `pipx ensurepath` would.

For each entry in `packages`, `pipx install` will be run. Entries can be a name, a name with a version spec (`"black==24.10.0"`, only used for the install), or an object with options:

- `includeDeps` adds `--include-deps`, so the commands of the app's dependencies are on your `PATH` too. Ansible needs this, because `ansible-playbook` belongs to its `ansible-core` dependency.
- `inject` runs `pipx inject` to add more packages to the app's environment, for plugins and libraries the app has to import (Poetry plugins, Ansible's `argcomplete`).

```json
[
  {
    "type": "pipx",
    "packages": [
      "poetry",
      "httpie",
      { "name": "ansible", "includeDeps": true, "inject": ["argcomplete"] }
    ]
  }
]
```

If you change the options of an object entry, it reinstalls the app with the new options. If you just specify a name, it only asks for the app, keeping any packages you injected into it by hand. If you remove an app from the list, it will be uninstalled on the next apply. Apps you installed yourself with `pipx install` are left alone.

## Destroying

Run `codify destroy pipx` to pick which apps to uninstall, or to remove pipx. Removing pipx first uninstalls the apps in your config, then pipx itself. It doesn't remove the `PATH` line for `~/.local/bin`, since other installers like uv and Claude Code install their commands in the same folder.

## Notes

- pipx runs apps with the Python it was installed with. To install Python versions themselves, use [pyenv](https://codifycli.com/resources/pyenv) or [uv](https://codifycli.com/resources/uv), which can also install command line tools with `uv tool install`.
- Upgrading isn't automatic. Run `pipx upgrade-all` when you want newer versions.
