# bun

[Bun](https://bun.sh) runs JavaScript and TypeScript, like Node.js, and comes with its own package manager, bundler and test runner in one program. People use it because it starts fast, runs `.ts` files without a build step, and `bun install` is much quicker than npm. Most Node.js projects run on it unchanged.

This resource installs Bun, puts it on your PATH and installs packages globally with `bun add -g`, so their commands (`tsc`, `biome`, `vercel`) work in any folder.

## How it works

Codify does what Bun's install script does, without needing curl:

1. Downloads the release zip for your computer from [GitHub](https://github.com/oven-sh/bun/releases) (`bun-darwin-aarch64.zip`, `bun-linux-x64.zip`...). On Intel CPUs without AVX2 it picks the `-baseline` build, and on a Mac running under Rosetta the Apple Silicon one.
2. Unzips it into `~/.bun/bin` (or `$BUN_INSTALL/bin` when you set `BUN_INSTALL`) and links `bunx` to it.
3. Adds these lines to `.zshrc` or `.bashrc`, unless Bun is already on your PATH there:
   ```bash
   # bun
   export BUN_INSTALL="$HOME/.bun"
   export PATH="$BUN_INSTALL/bin:$PATH"
   ```

`version` takes a release (`1.2.21`), `latest`, which upgrades Bun when a new release comes out, or `current`, which keeps whatever is installed. Leave it out and Codify installs the newest release once and then leaves it alone. Bun releases every few weeks, so `latest` is usually what you want.

`globalPackages` installs with `bun add -g` and checks what's there with `bun pm ls -g`. A package with an exact version (`typescript@5.7.2`) is installed again when a different version is there.

```json
[
  {
    "type": "bun",
    "version": "latest",
    "globalPackages": ["typescript", "@biomejs/biome"]
  }
]
```

If Bun is already installed some other way (Homebrew, `npm install -g bun`), Codify uses it as it is and only installs the global packages. It can't change the version of a Bun it didn't install.

## Destroying

`codify destroy bun` asks whether to remove some global packages or Bun itself. Removing Bun deletes `~/.bun`, which holds the global packages and Bun's package cache, and takes the Bun lines out of your shell startup files. A Bun installed with Homebrew or npm is left in place, with a message.

## Notes

- Open a new terminal after the first apply, so it picks up the new PATH.
- Bun reads `package.json` and `node_modules` like npm does, so you can switch an existing project over with `bun install`. It writes `bun.lock` instead of `package-lock.json`.
- Bun can sit next to Node.js. To manage Node.js versions see [nvm](https://codifycli.com/resources/nvm) or [fnm](https://codifycli.com/resources/fnm), and for another package manager [pnpm](https://codifycli.com/resources/pnpm).
- On Linux it needs `unzip`, which Codify installs with the [unzip](https://codifycli.com/resources/unzip) resource.
