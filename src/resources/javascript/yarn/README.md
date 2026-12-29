# yarn

JavaScript projects declare the packages they need in `package.json`, and package managers download them into `node_modules`. [Yarn](https://yarnpkg.com) is one of the big three package managers (next to npm and pnpm). Many projects require you to use Yarn: if a project has a `yarn.lock`, you should use `yarn` in that project. There are two lines of Yarn that behave very differently: Yarn 1 ("Classic") is frozen and only receives security fixes, while Yarn 2 and newer ("Berry", now Yarn 4) is maintained.

That split makes installing it confusing. `npm install -g yarn` only installs Yarn 1. Yarn's docs now recommend Corepack, a small tool that ships with Node.js and runs the exact Yarn version that each project asks for in the `packageManager` field of its `package.json`. This resource sets up Yarn that way and chooses the version you get outside of projects.

## How it works

Codify runs these with the Node.js on your PATH:

```bash
corepack enable yarn                 # puts a yarn command next to node
corepack install -g yarn@stable      # the global version: yarn@4.12.0 or yarn@1.22.22 when you set one
```

`corepack enable yarn` creates shims for `yarn` and `yarnpkg`. Corepack can also manage pnpm, but the [pnpm](https://codifycli.com/resources/pnpm) resource handles pnpm for Codify. Since Corepack prompts to confirm downloading a Yarn release the first time it is used, Codify sets `COREPACK_ENABLE_DOWNLOAD_PROMPT=0` when running Corepack commands.

For Node.js 25 and newer, Corepack is no longer included, so Codify first installs it with `npm install -g corepack`. If Node.js was installed via apt or dnf, the folder next to `node` is owned by root, so the `corepack enable` step runs with sudo.

`version` can be a release (`4.12.0`, `4` for the newest 4.x, `1.22.22` for Yarn Classic), a range (`>=4`), `latest` or `current`. `latest` refers to the newest Yarn 4 release, and is updated whenever a new release is out. To check the version, Codify runs `yarn --version` outside any project (inside a project, the project's `packageManager` field determines the version). If the version changes, it runs `corepack install -g` again.

```json
[
  { "type": "nvm", "global": "lts", "nodeVersions": ["lts"] },
  { "type": "yarn", "version": "latest" },
  { "type": "git-repository", "repository": "https://github.com/backstage/backstage.git", "directory": "~/projects/backstage" },
  { "type": "project-install", "directory": "~/projects/backstage" }
]
```

[project-install](https://codifycli.com/resources/project-install) will run `yarn install` if there's a `yarn.lock` and will wait for this resource if both are in the config.

## Destroying

`codify destroy yarn` runs `corepack disable yarn`, which removes the `yarn` command. The Yarn releases Corepack downloaded stay in `~/.cache/node/corepack`. A Yarn installed with `npm install -g yarn` is removed with `npm uninstall -g yarn`, and Homebrew's `yarn` formula with Homebrew.

## Notes

- Corepack's `yarn` lives next to `node`. With [nvm](https://codifycli.com/resources/nvm) or [fnm](https://codifycli.com/resources/fnm) every Node.js version has its own folder, so after you switch to a Node.js version that Codify didn't set up, run `corepack enable yarn` there too.
- If `yarn` already works (Homebrew's formula or `npm install -g yarn`), Codify keeps it, but can't change its version. Remove it and apply again to move to Corepack.
- Yarn 4 projects often keep their dependencies in `.yarn/cache` and use Plug'n'Play instead of `node_modules`. Editors need Yarn's SDK for that: `yarn dlx @yarnpkg/sdks vscode` inside the project.
