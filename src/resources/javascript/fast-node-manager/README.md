# fnm

[fnm](https://github.com/Schniz/fnm) (Fast Node Manager) installs several versions of Node.js side by side and switches between them. It's written in Rust, starts quickly, and switches versions automatically when you enter a folder with a `.nvmrc` or `.node-version` file.

This resource installs fnm, installs the Node.js versions you list and sets the default one. [nvm](https://codifycli.com/resources/nvm) does the same job and is more widely used.

## How it works

On macOS, fnm is installed with Homebrew. On Linux, Codify runs fnm's install script (installing `curl` and `unzip` first if needed). Codify then adds `eval "$(fnm env)"` to your shell RC file so fnm is loaded in every new shell.

Each entry in `nodeVersions` is installed with `fnm install`, and `defaultVersion` is set with `fnm default`. Versions can be partial (`20`) or one of two keywords:

- `lts` resolves to the newest LTS release.
- `latest` resolves to the newest release.

Each apply installs the release a keyword points to when a newer one is out. Older installs are kept until you remove them. `defaultVersion` accepts the same keywords:

```json
[
  {
    "type": "fnm",
    "nodeVersions": ["lts", "20"],
    "defaultVersion": "lts"
  }
]
```

Removing a version from `nodeVersions` uninstalls it on the next apply. Versions you installed with `fnm install` by hand stay.

## Destroying

`codify destroy fnm` asks which Node.js versions to uninstall, or whether to remove fnm itself. Removing fnm uninstalls it (with Homebrew if it was installed that way), deletes its data directory with every Node.js version in it, and removes the `fnm env` line from your shell RC file.

## Notes

- Open a new terminal after the first apply so your shell loads fnm.
- Use either fnm or [nvm](https://codifycli.com/resources/nvm), not both: they each put their own `node` on your PATH.
