# bun

[Bun](https://bun.sh) is a JavaScript and TypeScript runtime like Node.js, with a built-in package manager, bundler and test runner in a single program. It's popular for fast startup, running `.ts` files without a build step, and a `bun install` that is much faster than npm. Most Node.js projects work without modification.

This resource installs Bun, puts it on your PATH and installs packages globally with `bun add -g`, so you can use their commands (`tsc`, `biome`, `vercel`) in any folder.

## How it works

Codify does what Bun's install script does, but without curl:

1. Downloads the release zip for your computer from [GitHub](https://github.com/oven-sh/bun/releases) (`bun-darwin-aarch64.zip`, `bun-linux-x64.zip`...). On Intel CPUs without AVX2 it picks the `-baseline` build, and on a Mac running under Rosetta the Apple Silicon one.
2. Unzips it into `~/.bun/bin` (or `$BUN_INSTALL/bin` when you set `BUN_INSTALL`) and links `bunx` to it.
3. Adds these lines to `.zshrc` or `.bashrc`, unless Bun is already on your PATH there:
   ```bash
   # bun
   export BUN_INSTALL="$HOME/.bun"
   export PATH="$BUN_INSTALL/bin:$PATH"
   ```

`version` can be set to a release (`1.2.21`), `latest` (upgrades Bun when a new release is out), or `current` (keeps whatever is installed). If you omit it, Codify installs the newest release once and then leaves it alone. Bun releases every few weeks, so you usually want `latest`.

`globalPackages` are installed with `bun add -g` and checked with `bun pm ls -g`. If a package is installed with an exact version (`typescript@5.7.2`), it is installed again when the version differs.

```json
[
  {
    "type": "bun",
    "version": "latest",
    "globalPackages": ["typescript", "@biomejs/biome"]
  }
]
```

If Bun is already installed by other means (Homebrew, `npm install -g bun`), Codify uses the existing installation and only installs the global packages. It cannot change the version of a Bun that it did not install.

## Destroying

`codify destroy bun` asks whether to remove Bun or some global packages. Removing Bun deletes `~/.bun` (which contains the global packages and Bun's package cache) and removes the Bun lines from your shell startup files. If Bun was installed with npm or Homebrew, it is left in place and you'll see a message.

## Notes

- Open a new terminal after the first apply, so it picks up the new PATH.
- Bun reads `package.json` and `node_modules` like npm does, so you can switch an existing project over with `bun install`. It writes `bun.lock` instead of `package-lock.json`.
- Bun can sit next to Node.js. To manage Node.js versions see [nvm](https://codifycli.com/resources/nvm) or [fnm](https://codifycli.com/resources/fnm), and for another package manager [pnpm](https://codifycli.com/resources/pnpm).
- On Linux it needs `unzip`, which Codify installs with the [unzip](https://codifycli.com/resources/unzip) resource.
