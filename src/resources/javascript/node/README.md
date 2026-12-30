# node

[Node.js](https://nodejs.org) runs JavaScript outside the browser. Web tooling like Vite, Next.js and Astro runs on it, so do the command line tools you install with npm, and so do many backends. Most developers install it with a version manager (nvm, fnm or mise) so they can keep several versions and switch between them.

This resource makes sure a Node.js that fits the version you ask for is installed. It installs nothing itself. Before planning, Codify looks at your machine and picks the version manager you already use, so you don't end up with nvm next to the mise you set up yourself, and a second copy of the same Node.js.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `node --version` in a new shell. When that version fits, nothing is installed, whatever put it there (Homebrew, the official installer, Volta).
2. Your config declares [nvm](https://codifycli.com/resources/nvm), [fnm](https://codifycli.com/resources/fnm) or a [mise-tool](https://codifycli.com/resources/mise-tool) for node. The version is added to it. Its default version stays the one you set.
3. nvm or fnm already has a version that fits (mise too, for a release like `22` or the `lts` and `latest` keywords). Nothing is installed, and the plan warns when a different Node.js comes first on your PATH.
4. nvm or fnm is installed. The version is installed with it.
5. None of them is. nvm is installed, with the version.

mise is only used to install when your config has a `mise-tool` for node, because writing a version to it replaces the versions of node in your global mise config.

The plan shows what was picked, under the resource that does the work:

```
fnm will be modified
  ↳ for node: fnm is installed
```

When nothing needs to happen, the plan lists it under "Already installed".

```json
[
  { "type": "node", "version": ">=22.12" },
  { "type": "pnpm" }
]
```

`version` takes a release (`22`, `22.12.0`), a range (`>=22.12`, `^20`) or a keyword. `current`, the default, accepts any Node.js and installs the newest LTS release when there is none. `lts` and `latest` follow new releases: when a newer one is out, the plan installs it next to the old one.

Resources that need Node.js, like [pnpm](https://codifycli.com/resources/pnpm), can depend on `node` with `dependsOn: ["node"]`. They then run after whichever version manager installed it, or right away when Node.js was already there.

`codify refresh` writes the Node.js you run now, the one on your PATH. A version it still fits stays as you wrote it (`>=20`, `lts`), and one it doesn't is replaced: with Node.js 24 on your PATH, `"20"` becomes `"24"`. `codify import node` adds a `node` block with that version. `codify init` doesn't add one, since it already imports nvm, fnm or mise.

## Destroying

`codify uninstall node` lists every Node.js version on the machine, by the version manager it's in (nvm, fnm, mise), and you pick the ones to remove. If your codify file asks for a version, the versions it matches are picked already. The version managers themselves stay installed.

A Node.js installed some other way, like Homebrew's `node` formula or apt's `nodejs`, is shown above the list but can't be picked: Codify leaves it.

With `-y` there's nothing to pick from, so Codify removes only the versions your config matches. Without a version in the config it stops and asks you to run it again without `-y`.

## Notes

- `node` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- In templates, prefer `node` over `nvm`: people who already have Node.js keep their setup.
- To pick the version manager yourself, declare it in your config next to `node`, or use [nvm](https://codifycli.com/resources/nvm) or [fnm](https://codifycli.com/resources/fnm) directly.
