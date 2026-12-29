# deno

[Deno](https://deno.com) is like Node.js in that it runs JavaScript and TypeScript outside the browser. It was started by the original author of Node.js to fix things he regretted about Node.js: it runs `.ts` files directly, it has a formatter (`deno fmt`), linter (`deno lint`) and test runner (`deno test`) in the same program, and it doesn't allow a script to read your files or reach the network without your permission (`--allow-read`, `--allow-net`). It can also run most npm packages, so `deno run npm:cowsay` works.

This resource installs Deno and adds it to your PATH. It can keep Deno on the newest release or on a version you pick.

## How it works

Codify does what Deno's install script (`curl -fsSL https://deno.land/install.sh | sh`) does, but without curl:

1. Downloads the release zip for your computer from [GitHub](https://github.com/denoland/deno/releases) (`deno-aarch64-apple-darwin.zip`, `deno-x86_64-unknown-linux-gnu.zip`...). On a Mac running under Rosetta it picks the Apple Silicon build.
2. Unzips it into `~/.deno/bin` (or `$DENO_INSTALL/bin` when you set `DENO_INSTALL`).
3. Adds these lines to `.zshrc` or `.bashrc`, unless Deno is already on your PATH there:
   ```bash
   # deno
   export DENO_INSTALL="$HOME/.deno"
   export PATH="$DENO_INSTALL/bin:$PATH"
   ```

`version` can be a release (`2.5.6`), `latest` (upgrade Deno when a new release comes out) or `current` (keep whatever is installed). If omitted, Codify installs the newest release once and then leaves it alone.

```json
[
  {
    "type": "deno",
    "version": "latest"
  }
]
```

If you have Deno installed some other way (Homebrew, npm), Codify will use the existing Deno installation. Codify cannot change the version of a Deno installation it didn't install. If you want to update the version of a Deno installed with Homebrew, use `brew upgrade deno`, or uninstall the existing Deno and let Codify install Deno.

## Destroying

`codify destroy deno` removes `~/.deno` (including commands you installed using `deno install -g`) and removes the Deno lines from your shell startup files (including the `. "$HOME/.deno/env"` line that newer install scripts add). The cache of downloaded modules is kept: `deno info` will tell you where it lives if you want to reclaim the space. If Deno was installed with npm or Homebrew, it is left in place and a message is printed.

## Notes

- Open a new terminal after the first apply, so it picks up the new PATH.
- For editor support install the `denoland.vscode-deno` extension in [VS Code](https://codifycli.com/resources/vscode) or [Cursor](https://codifycli.com/resources/cursor). It's off by default in each project: run "Deno: Initialize Workspace Configuration" from the command palette, or add a `deno.json` file.
- `deno upgrade` works too, but Codify will move a pinned version back on the next apply.
- On Linux it needs `unzip`, which Codify installs with the [unzip](https://codifycli.com/resources/unzip) resource.
- Other JavaScript runtimes: [bun](https://codifycli.com/resources/bun), and Node.js through [nvm](https://codifycli.com/resources/nvm) or [fnm](https://codifycli.com/resources/fnm).
