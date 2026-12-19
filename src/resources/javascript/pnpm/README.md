# pnpm

[pnpm](https://pnpm.io) is a package manager for JavaScript projects, like npm but faster and lighter on disk: packages are stored once and shared between projects. pnpm can also install Node.js itself.

This resource installs pnpm and can set the Node.js version it provides, so it's enough for a working Node.js setup.

## How it works

Codify runs pnpm's official install script, which installs pnpm into `PNPM_HOME` (`~/Library/pnpm` on macOS, `~/.local/share/pnpm` on Linux) and adds it to your shell startup file.

`version` picks the release. Without it, any pnpm counts and Codify installs the latest. A release number (`12.23.0`) or a range (`>=10`) is checked against the installed pnpm on every plan, and `latest` upgrades when a new release is out. When the installed pnpm doesn't fit, Codify switches it with `pnpm self-update`, which can also go back to an older release:

```json
[
  {
    "type": "pnpm",
    "version": "12.23.0"
  }
]
```

Some projects only run with the exact pnpm release in their `package.json` (`engines` or `devEngines`), and fail with `ERR_PNPM_UNSUPPORTED_ENGINE` under any other. Set `version` to that release.

`globalEnvNodeVersion` installs a Node.js version through pnpm and makes it the global `node`:

```json
[
  {
    "type": "pnpm",
    "globalEnvNodeVersion": "22"
  }
]
```

## Destroying

Destroying deletes `PNPM_HOME` (the Node.js versions installed by pnpm go with it) and removes the pnpm lines from your shell startup file. If pnpm was installed with npm or a system package manager instead, Codify uninstalls it with that tool.

## Notes

- `globalEnvNodeVersion` may conflict with Node.js installed another way, for example with nvm. Pick one tool to manage Node.js.
- Open a new terminal after the first apply so your shell picks up `PNPM_HOME`.
