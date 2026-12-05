# pnpm

[pnpm](https://pnpm.io) is a package manager for JavaScript projects, like npm but faster and lighter on disk: packages are stored once and shared between projects. pnpm can also install Node.js itself.

This resource installs pnpm and can set the Node.js version it provides, so it's enough for a working Node.js setup.

## How it works

Codify runs pnpm's official install script, which installs pnpm into `PNPM_HOME` (`~/Library/pnpm` on macOS, `~/.local/share/pnpm` on Linux) and adds it to your shell startup file. Set `version` to install a specific release instead of the latest.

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
