---
name: create-resource
description: Add a new resource to the Codify default plugin (a Resource class with a Zod schema, README, registry metadata, examples, completions, unit and integration tests), or rework an existing one. Use when asked to support a new tool, app, CLI or config file in Codify, or to add a parameter or feature to a resource.
---

# Creating a Codify resource

CLAUDE.md is the reference for the framework (lifecycle, parameter settings, `requires`, primary parameters, READMEs,
groups, completions). This skill is the order to work in and the decisions that are easy to get wrong. Read the CLAUDE.md
section a step points to before doing that step.

**Never run integration tests on this machine (`test/**`, `npm test`, `npm run test:integration*`).** They install
real software. Run them on GitHub Actions instead (step 8): a new resource isn't done until its test passes there on
both macOS and Linux.

## 1. Research the tool first

Before writing code, find out, for macOS and Linux:

1. **How to install it without prompts.** Prefer a package manager (`Utils.installViaPkgMgr`), then the vendor's
   apt/dnf repository, then an official installer script or binary. Look up the flags that skip every question
   (`--yes`, `--type=... --lang=ts`, `< /dev/null`). A command that waits for input hangs the apply.
2. **How to tell it is installed.** Where it lives (app bundle, binary on PATH, `~/.tool`), and every name it has had.
   Vendors rename things: the `cursor` cask now installs `Grok Build.app` and its CLI moved from `bin/cursor` to
   `bin/code`. Check every known name and path, never just one.
3. **How to uninstall it** cleanly, including the PATH line or repository it added.
4. **Where its settings live** (files, `defaults`, a CLI command) and their format.
5. **What needs a login or a key.** Keep it out of the install. Credentials go in an optional parameter marked
   `isSensitive`, or a separate auth resource (`github-cli-auth`, `wrangler-auth`), so the resource works without them.

Then find the closest existing resource and copy its shape:

| Kind | Look at |
|------|---------|
| CLI installed with a package manager | `pgcli/pgcli.ts`, `terraform/` |
| App with extensions, settings, MCP servers | `cursor/`, `vscode/`, `claude-code/` |
| Version manager (`latest` / `lts`) | `javascript/nvm/` (`VersionsParameter`, `GlobalVersionParameter`) |
| Package manager with a list of packages | `homebrew/`, `ollama/` (models) |
| Shell startup file (.zshrc, .bashrc) | `shell/alias/`, `shell/shell-tweaks/` |
| One resource per item (`allowMultiple`) | `git/repository/`, `shell/alias/` |
| Login or token | `github-cli/github-cli-auth/`, `cloudflare/wrangler-auth/` |
| Project scaffolding and deploy | `cloudflare/cloudflare-worker/` |

## 2. Design before you write

- **id and folder.** The id is the tool's name in lowercase (`cursor`, `wrangler-auth`). One resource per folder;
  related resources go in subfolders named by id under a group folder with a `group.json` (CLAUDE.md "Documentation").
- **Operating systems.** Support macOS and Linux unless the tool doesn't exist on one. A resource that is macOS only by
  accident blocks every template that uses it on Linux.
- **The smallest useful set of parameters.** Add what people set up on day one, not every flag the tool has. Every
  parameter is optional unless the tool can't work without it. Leave out anything a user can't explain.
- **Plain or stateful.** If a parameter has its own state on the system (installed extensions, a settings file, a list
  of packages), make it a `StatefulParameter` (CLAUDE.md "Stateful Parameters"). Settings files are merged: keys the
  user didn't list are kept.
- **Primary parameters.** Mark the optional parameters most people set with `primary: true`. When none fits (IDEs),
  add the id to `NO_PRIMARY_PARAMETERS` in `src/resources/primary-parameters.test.ts`.
- **Destroy.** Package and version managers mark their item lists `destroyItems: true`; ones that are never removed
  themselves add `destroy: { mode: 'itemsOnly' }` (CLAUDE.md "destroyItems").
- **Prerequisites.** `requires: { macOS: ['homebrew'] }` when it installs with brew, `'xcode-tools'` when it runs git,
  make or a compiler, and `linux: ['curl']` when it runs an install script. `dependencies` only orders resources already in the config (CLAUDE.md "Requires").
- **What templates will need.** If a template would otherwise reach for an `action` (a raw shell script) to finish the
  job, that is a parameter this resource is missing. Add it here.

If a design decision is the user's to make (which installer, whether to manage a config file), ask before writing.

## 3. Write the schema

A Zod schema in the resource file (CLAUDE.md "Schema Validation"):

- `.describe()` on every field, nested ones too, put **after** checks like `.min()` / `.regex()`. Say what the value
  does and give an example (`e.g. ["ms-python.python"]`). The build fails on missing descriptions.
- The schema's own `.describe()` is the resource description shown in search: say what it installs or manages, with
  the words people search for. Add `.meta({ $comment: '<github README url>' })`.
- Values written into shell files are validated (`SAFE_DOUBLE_QUOTED_VALUE_REGEX`, `SAFE_ALIAS_NAME_REGEX` in
  `src/utils/shell-escape.ts`), and quoted with `escapeSingleQuoted`.
- `export type MyConfig = z.infer<typeof schema>`. No JSON schema files, no hand written interfaces.

## 4. Implement the lifecycle

- `refresh()` returns `null` when the tool isn't installed, the current values when it is. It runs with the shell RC
  sourced. Never throw for "not installed".
- `create` / `modify` / `destroy` don't source the RC: pass `{ interactive: true }` when the command needs PATH from it,
  and `{ stdin: true }` only when the user has to type or log in.
- `Utils.installViaPkgMgr` / `uninstallViaPkgMgr` for packages, never `brew` or `apt-get` directly.
  `{ requiresRoot: true }`, never `sudo`.
- Messages go through `Utils.log()`, only for things the user should know: files Codify edits, something skipped on
  purpose, a dependency it installed. No progress or success messages, never `console.log`.
- Write to shell startup files with `FileUtils` helpers, or one marked block (`shell-tweaks`) so it can be found and
  removed again.
- Destroy only what the resource installed. Leave the user's data and things installed by hand, and say what was kept.

## 5. Put the logic in pure functions and unit test them

Parsing output, building commands, finding paths: put them in a helper file next to the resource
(`wrangler-utils.ts`, `cursor-paths.ts`, `snippets.ts`) and test them in a `*.test.ts` beside it. Pass file system
checks in as an argument (`findCursorApps(dir, exists)`) so tests need no real files. These are the tests you can run.

## 6. Registry, examples, README, completions

1. `registry` in `getSettings()`: `category`, `keywords` (lowercase words not already in the id or description),
   `homepage`, `alternatives` on one side only.
2. `defaultConfig` and `exampleConfigs`: follow the `add-examples` skill.
3. `README.md` next to the resource, starting with `# <id>`. Written for someone who has never heard of the tool, links
   to other resources absolute (CLAUDE.md "Documentation"). Run it through the humanizer skill.
4. `icon.svg` next to it when the tool has a logo: `curl -o icon.svg https://cdn.simpleicons.org/<slug>` (brand color,
   CC0). Skip it when a parent folder's icon already fits or there is no logo (CLAUDE.md "Icons").
5. Completions for every text parameter with values worth suggesting (packages, versions, models, regions, common
   file names; not secrets or names only the user knows): a file in `completions/`
   named `<id>.$.<parameter>.ts`, checked with `npm run completions:dry-run -- --only <id>` (CLAUDE.md "Completions").

## 7. Register and test

1. Add it to `createResources()` in `src/plugin-resources.ts`.
2. Write `test/<category>/<id>.test.ts` with `PluginTester.fullTest`: apply, modify the parameters that can change,
   destroy, checking each with `testSpawn`. Tests that need an account use `it.skipIf(!process.env.TOKEN)`. Don't run
   it here: it runs on GitHub in step 8.
3. Run what is safe:
   ```bash
   npm run test:unit
   ```
   ```bash
   npx tsc --noEmit
   ```
   ```bash
   npm run build
   ```
   The unit tests check the README, groups, primary parameters, `requires` and `console.log`. The build checks the
   descriptions.

## 8. Test on GitHub and ship it

1. Push a branch (never `main`) and open a pull request for every resource or fix. The PR says what the resource does
   for the user and how it installs on each OS.
2. Run its integration test on both operating systems with the test workflows (CLAUDE.md "Integration tests on
   GitHub"). Pass the test file, so only it runs:
   ```bash
   gh workflow run run-all-tests-linux.yaml --ref <branch> -f tests='test/<category>/<id>.test.ts'
   ```
   ```bash
   gh workflow run run-all-tests-macos.yaml --ref <branch> -f tests='test/<category>/<id>.test.ts'
   ```
   Without the `gh workflow` command, the same call is
   `gh api -X POST repos/codifycli/default-plugin/actions/workflows/<file>/dispatches -f ref=<branch> -f 'inputs[tests]=<files>'`.
3. Wait for both runs. When one fails, read its log (`gh run view <id> --log-failed`, or the jobs API), fix the resource
   or the test, push, and run that OS again. Don't skip a test or mark it `skipIf` to get a green run, unless the test
   needs an account the workflow doesn't have.
4. Put the links to the passing Linux and macOS runs in the PR. A resource that hasn't passed on both isn't released,
   and isn't used in a template or a tutorial.
5. The user merges and deploys.

## Checklist

- [ ] Installs on macOS and Linux without prompts, detects every known name and path
- [ ] Schema: a `.describe()` on every field, a searchable resource description, the README link in `$comment`
- [ ] Credentials optional and `isSensitive`
- [ ] Stateful parameters for anything with its own state, primary parameters marked
- [ ] `requires` / `dependencies`, `destroyItems` / `destroy.mode` where they apply
- [ ] Pure helpers with unit tests
- [ ] `registry` metadata, `defaultConfig`, two `exampleConfigs`
- [ ] README, completions where values come from a list
- [ ] Registered, integration test written (not run locally), unit tests, tsc and build pass
- [ ] Pull request opened, integration test passed on GitHub on macOS and Linux, runs linked in the PR
