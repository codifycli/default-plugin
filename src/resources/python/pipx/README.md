# pipx

Lots of handy programs are written in Python and published on PyPI: Poetry, Ansible, black, httpie, pre-commit. Installing them with `pip install` puts all of them in one shared Python, where two tools that want different versions of the same library break each other. Newer versions of Ubuntu, Debian and Fedora go further and refuse `pip install` outside a virtual environment, with an `externally-managed-environment` error. [pipx](https://pipx.pypa.io) is the fix the Python packaging team recommends: it gives every app its own private virtual environment and puts only the app's commands on your `PATH`.

This resource installs pipx, adds its bin folder to your `PATH` and installs the apps you list.

## How it works

On macOS pipx is installed with Homebrew. On Linux it comes from your package manager (`pipx` on apt and dnf, `python-pipx` on pacman). Codify then adds pipx's bin folder (`~/.local/bin` unless you set `PIPX_BIN_DIR`) to your shell startup file, which is what `pipx ensurepath` would do.

Each entry in `packages` is installed with `pipx install`. An entry can be a name, a name with a version spec (`"black==24.10.0"`, only used for the install), or an object with options:

- `includeDeps` adds `--include-deps`, so the commands of the app's dependencies are on your `PATH` too. Ansible needs this: `ansible-playbook` belongs to its `ansible-core` dependency.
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

Changing the options of an object entry reinstalls that app with the new ones. A plain name only asks for the app, so packages you injected into it by hand are kept. Taking an app out of the list uninstalls it on the next apply, and apps you installed with `pipx install` yourself are left alone.

## Destroying

`codify destroy pipx` asks which apps to uninstall, or whether to remove pipx. Removing pipx uninstalls the apps in your config first, then pipx itself. The `PATH` line for `~/.local/bin` stays, since Claude Code, uv and other installers put their commands in the same folder.

## Notes

- pipx runs apps with the Python it was installed with. To install Python versions themselves, use [pyenv](https://codifycli.com/resources/pyenv) or [uv](https://codifycli.com/resources/uv), which can also install command line tools with `uv tool install`.
- Upgrading isn't automatic: run `pipx upgrade-all` when you want newer versions.
