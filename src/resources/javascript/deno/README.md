# deno

[Deno](https://deno.com) runs JavaScript and TypeScript outside the browser, like Node.js. It was started by Node's original author to fix what he regretted about Node: it runs `.ts` files directly, ships a formatter (`deno fmt`), linter (`deno lint`) and test runner (`deno test`) in the same program, and a script can't read your files or reach the network unless you allow it (`--allow-read`, `--allow-net`). It also runs most npm packages, so `deno run npm:cowsay` works.

This resource installs Deno and puts it on your PATH. It can keep Deno on the newest release or on a version you pick.

## How it works

Codify does what Deno's install script (`curl -fsSL https://deno.land/install.sh | sh`) does, without needing curl:

1. Downloads the release zip for your computer from [GitHub](https://github.com/denoland/deno/releases) (`deno-aarch64-apple-darwin.zip`, `deno-x86_64-unknown-linux-gnu.zip`...). On a Mac running under Rosetta it picks the Apple Silicon build.
2. Unzips it into `~/.deno/bin` (or `$DENO_INSTALL/bin` when you set `DENO_INSTALL`).
3. Adds these lines to `.zshrc` or `.bashrc`, unless Deno is already on your PATH there:
   ```bash
   # deno
   export DENO_INSTALL="$HOME/.deno"
   export PATH="$DENO_INSTALL/bin:$PATH"
   ```

`version` takes a release (`2.5.6`), `latest`, which upgrades Deno when a new release comes out, or `current`, which keeps whatever is installed. Leave it out and Codify installs the newest release once and then leaves it alone.

```json
[
  {
    "type": "deno",
    "version": "latest"
  }
]
```

If Deno is already installed some other way (Homebrew, npm), Codify uses it as it is. It can't change the version of a Deno it didn't install: upgrade that one with `brew upgrade deno`, or uninstall it and let Codify install Deno.

## Destroying

`codify destroy deno` deletes `~/.deno`, which also holds the commands you installed with `deno install -g`, and takes the Deno lines out of your shell startup files (also the `. "$HOME/.deno/env"` line newer install scripts write). The cache of downloaded modules stays: `deno info` prints where it is if you want the space back. A Deno installed with Homebrew or npm is left in place, with a message.

## Notes

- Open a new terminal after the first apply, so it picks up the new PATH.
- For editor support install the `denoland.vscode-deno` extension in [VS Code](https://codifycli.com/resources/vscode) or [Cursor](https://codifycli.com/resources/cursor). It's off by default in each project: run "Deno: Initialize Workspace Configuration" from the command palette, or add a `deno.json` file.
- `deno upgrade` works too, but Codify will move a pinned version back on the next apply.
- On Linux it needs `unzip`, which Codify installs with the [unzip](https://codifycli.com/resources/unzip) resource.
- Other JavaScript runtimes: [bun](https://codifycli.com/resources/bun), and Node.js through [nvm](https://codifycli.com/resources/nvm) or [fnm](https://codifycli.com/resources/fnm).
