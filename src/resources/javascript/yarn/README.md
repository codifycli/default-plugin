# yarn

JavaScript projects list the packages they need in `package.json`, and a package manager downloads them into `node_modules`. [Yarn](https://yarnpkg.com) is one of the big three package managers next to npm and pnpm, and many projects require it: if a project has a `yarn.lock`, you're expected to run `yarn` there. Yarn comes in two lines that behave quite differently. Yarn 1 ("Classic") is frozen and only gets security fixes. Yarn 2 and newer ("Berry", now Yarn 4) is the maintained one.

Installing it is confusing because of that split. `npm install -g yarn` only gives you Yarn 1. Yarn's docs now say to use Corepack, a small tool that comes with Node.js and runs the exact Yarn version each project asks for in the `packageManager` field of its `package.json`. This resource sets Yarn up that way and picks the version you get outside of projects.

## How it works

Codify runs, with the Node.js on your PATH:

```bash
corepack enable yarn                 # puts a yarn command next to node
corepack install -g yarn@stable      # the global version: yarn@4.12.0 or yarn@1.22.22 when you set one
```

`corepack enable yarn` only adds `yarn` (and `yarnpkg`). Corepack can also shim pnpm, but Codify leaves pnpm to the [pnpm](https://codifycli.com/resources/pnpm) resource. Corepack asks before it downloads a Yarn release for the first time, so Codify sets `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` for its own commands.

Node.js 25 and newer don't include Corepack any more. Then Codify installs it first with `npm install -g corepack`. When Node.js came from apt or dnf, the folder next to `node` belongs to root and the `corepack enable` step runs with sudo.

`version` takes a release (`4.12.0`, `4` for the newest 4.x, `1.22.22` for Yarn Classic), a range (`>=4`), `latest` or `current`. `latest` is the newest Yarn 4 release and is upgraded when a new one is out. Codify checks the version by running `yarn --version` outside any project, because inside a project the project's `packageManager` field decides. A change of version runs `corepack install -g` again.

```json
[
  { "type": "nvm", "global": "lts", "nodeVersions": ["lts"] },
  { "type": "yarn", "version": "latest" },
  { "type": "git-repository", "repository": "https://github.com/excalidraw/excalidraw.git", "directory": "~/projects/excalidraw" },
  { "type": "project-install", "directory": "~/projects/excalidraw" }
]
```

[project-install](https://codifycli.com/resources/project-install) runs `yarn install` for projects with a `yarn.lock` and waits for this resource when both are in the config.

## Destroying

`codify destroy yarn` runs `corepack disable yarn`, which removes the `yarn` command. The Yarn releases Corepack downloaded stay in `~/.cache/node/corepack`. A Yarn installed with `npm install -g yarn` is removed with `npm uninstall -g yarn`, and Homebrew's `yarn` formula with Homebrew.

## Notes

- Corepack's `yarn` lives next to `node`. With [nvm](https://codifycli.com/resources/nvm) or [fnm](https://codifycli.com/resources/fnm) every Node.js version has its own folder, so after you switch to a Node.js version that Codify didn't set up, run `corepack enable yarn` there too.
- If `yarn` already works (Homebrew's formula or `npm install -g yarn`), Codify keeps it, but can't change its version. Remove it and apply again to move to Corepack.
- Yarn 4 projects often keep their dependencies in `.yarn/cache` and use Plug'n'Play instead of `node_modules`. Editors need Yarn's SDK for that: `yarn dlx @yarnpkg/sdks vscode` inside the project.
