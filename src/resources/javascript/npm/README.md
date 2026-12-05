# npm

Installs global npm packages, the command-line tools you'd otherwise install with `npm install -g` (TypeScript, ESLint, Prettier and so on).

## How it works

npm comes with Node.js, so this resource doesn't install npm. Put a Node.js installer such as [nvm](../nvm/README.md) or [pnpm](../pnpm/README.md) in the same config; Codify applies it first.

Each entry in `globalInstall` is installed with `npm install --global`. Pin a version with `name@version`:

```json
[
  { "type": "nvm", "nodeVersions": ["lts"], "global": "lts" },
  {
    "type": "npm",
    "globalInstall": ["typescript", "nodemon@3.1.10"]
  }
]
```

Removing a package from the list uninstalls it on the next apply. Global packages you installed yourself and never listed are left alone.

## Destroying

npm is never removed. `codify destroy npm` asks which global packages to uninstall instead.

## Notes

- Global packages belong to the active Node.js version. When you switch versions with nvm or fnm, packages installed under the old version aren't available under the new one.
- Some packages compile native code during install, so on macOS Codify adds the Xcode Command Line Tools to the plan when they're missing.
