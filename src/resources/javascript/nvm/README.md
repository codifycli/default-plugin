# nvm

[nvm](https://github.com/nvm-sh/nvm) (Node Version Manager) installs several versions of Node.js side by side and switches between them. Projects often need different Node versions, and nvm lets each one use its own.

This resource installs nvm, installs the Node.js versions you list and sets the default one.

## How it works

Codify runs nvm's install script, which adds the lines that load nvm to your shell startup file. Each entry in `nodeVersions` is then installed with `nvm install`, and `global` is set with `nvm alias default`.

Versions can be partial: `20` matches whichever 20.x release is installed, or installs the newest 20.x when none is. Two keywords track releases over time:

- `lts` resolves to the newest LTS release.
- `latest` resolves to the newest release.

Each apply installs the release a keyword points to when a newer one is out. Older installs are kept until you remove them. `global` accepts the same keywords, so `"global": "lts"` follows whatever `lts` resolves to in `nodeVersions`:

```json
[
  {
    "type": "nvm",
    "nodeVersions": ["lts", "18"],
    "global": "lts"
  }
]
```

Removing a version from `nodeVersions` uninstalls it on the next apply. Versions you installed with `nvm install` by hand stay.

## Destroying

`codify destroy nvm` asks which Node.js versions to uninstall, or whether to remove nvm itself. Removing nvm deletes `$NVM_DIR` (every installed Node.js version and global package goes with it) and removes the nvm lines from your shell startup file.

## Notes

- Open a new terminal after the first apply so your shell loads nvm.
- If `npm_config_prefix` is set in your environment, nvm refuses to work. Codify adds `unset npm_config_prefix` to your shell startup file when it finds it.
- Use either nvm or [fnm](https://codifycli.com/resources/fnm), not both: they each put their own `node` on your PATH.
