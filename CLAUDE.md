# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **Codify plugin** that provides 50+ declarative system configuration resources (Homebrew, Git, shell aliases, Python environments, etc.) built on the `@codifycli/plugin-core` framework. Users write JSON configurations describing their desired system state, and the framework generates and executes plans to achieve that state.

## Build and Test Commands

**NEVER run integration tests on the local machine — not `npm test`, `npm run test:integration`, `npm run test:integration:dev`, nor `vitest` against anything under `test/**`.** Integration tests install and uninstall real tools/binaries (Homebrew formulae, CLIs, etc.) via the actual system package managers, and can mangle the user's local dev setup. The user runs these manually themselves inside a VM. If integration test coverage is needed, tell the user what to run and let them run it — do not run it yourself under any circumstance, even if asked to "verify" or "confirm" a fix. Unit tests (`npm run test:unit`, or `vitest` against `src/**/*.test.ts`) are safe and fine to run.

```bash
# Build the plugin (compiles TypeScript, bundles with Rollup, generates schemas.json)
npm run build

# Run all tests (unit + integration) — DO NOT RUN LOCALLY, see warning above
npm test

# Run unit tests only (fast - tests in src/**/*.test.ts) — safe to run locally
npm run test:unit

# Run integration tests only (slow - full lifecycle tests in test/**/*.test.ts) — DO NOT RUN LOCALLY, user runs this in a VM
npm run test:integration

# Run integration tests in development mode — DO NOT RUN LOCALLY, user runs this in a VM
npm run test:integration:dev

# Deploy to Cloudflare R2
npm run deploy

# Deploy beta version
npm run deploy:beta
```

**Integration tests on GitHub:** Test all (Linux), Test all (MacOS) and Test (Windows) (`test/windows` on
`windows-latest`, without the wsl test, which needs nested virtualization: run it with `-f tests=wsl` on a runner that
has it) run every night on `main`. To run them on a
branch, or only some tests, start them by hand. The `tests` input takes resource types, folders or files under `test/`
(space or comma separated) and runs them in one job; empty runs everything. `scripts/select-tests.ts` turns it into
files: `fnm` runs `fast-node-manager.test.ts` and `fnm-version-aliases.test.ts`, `git` runs `git.test.ts` (not
`git-lfs.test.ts`), `shell` runs `test/shell/`, and a name that matches nothing fails the run. Dispatching the same `tests` again on the same
branch cancels the older run (`concurrency`), so stale runs don't hold the scarce macOS runners; scheduled runs never
cancel one. Pull request and dispatched template tests cancel the same way.

```bash
gh workflow run run-all-tests-linux.yaml --ref <branch> -f tests='nvm test/python/uv.test.ts'
gh workflow run run-all-tests-macos.yaml --ref <branch> -f tests='nvm test/python/uv.test.ts'
```

**Running a single test:**
```bash
# Unit test
npx vitest src/resources/shell/path/path-resource.test.ts

# Integration test
npx vitest test/shell/path.test.ts
```

## Core Architecture

### Plugin System

This plugin uses a **Resource-based architecture** where:

1. Each resource type (git, homebrew, alias, etc.) extends the `Resource<ConfigType>` base class from `@codifycli/plugin-core`
2. Resources are registered in `src/plugin-resources.ts` (`createResources()`), which `src/index.ts` passes to `Plugin.create('default', ...)`
3. Resources implement 5 core lifecycle methods:
   - `getSettings()` - Define schema, parameters, dependencies, OS support
   - `refresh()` - Read current system state
   - `create()` - Create new resource
   - `modify()` - Modify existing resource (optional)
   - `destroy()` - Remove resource

### Resource Registration

All resources are registered in `/src/plugin-resources.ts` and passed to the plugin in `/src/index.ts`:

```typescript
export function createResources(): Resource<any>[] {
  return [
    new GitResource(),
    new HomebrewResource(),
    new AliasResource(),
    // ... 50+ more resources
  ];
}
```

Unit tests call `createResources()` to read every resource's settings (`src/resources/groups.test.ts`).

```typescript
// src/index.ts
runPlugin(Plugin.create('default', createResources(), { minSupportedCliVersion: MIN_SUPPORTED_CLI_VERSION }))
```

### Resource Lifecycle Pattern

Every resource follows this pattern:

```typescript
export class MyResource extends Resource<MyConfig> {
  getSettings(): ResourceSettings<MyConfig> {
    return {
      id: 'unique-id',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema: JSONSchema or ZodSchema,
      parameterSettings: { /* ... */ },
      dependencies: ['other-resource-ids'],
      allowMultiple: { /* ... */ },
      refreshInput: { /* how refresh() is called for import, refresh and destroy */ },
      import: { /* disabled, supersededBy */ },
      destroy: { /* mode, removeStatefulParametersFirst */ },
      registry: { /* category, keywords, homepage, alternatives, defaultConfig, exampleConfigs */ },
    }
  }

  async refresh(params): Promise<Partial<MyConfig> | null> {
    // Returns null if resource doesn't exist
    // Returns object with current state if it exists
  }

  async create(plan): Promise<void> { /* ... */ }
  async modify(pc, plan): Promise<void> { /* ... */ }
  async destroy(plan): Promise<void> { /* ... */ }
}
```

### Three Resource Complexity Levels

**1. Simple Singleton** (e.g., `shell/alias/alias-resource.ts`):
- One resource instance per config entry
- Uses `allowMultiple.identifyingParameters: ['alias']` to support multiple aliases
- Each unique identifying parameter value becomes a separate resource

**2. Multi-Declaration** (e.g., `shell/aliases/aliases-resource.ts`):
- Manages multiple items in a single resource (array of aliases)
- Uses Zod schemas for type safety
- Implements `declarationsOnly` mode for stateless/stateful behavior

**3. Complex with Auto-Discovery** (e.g., `git/repository/git-repository.ts`):
- Supports multiple configuration modes (single repo vs multiple repos)
- Uses `allowMultiple.matcher()` for custom matching logic
- Uses `allowMultiple.findAllParameters()` for system discovery
- Declares `dependencies` to ensure prerequisites are met

## Declarative vs Stateful Resources

**CRITICAL DISTINCTION:**

### Declarative Mode (Default)
- Framework only manages **explicitly declared items** in the config
- System state is filtered to match declarations
- Safer default - won't accidentally capture unwanted system state
- Example: Only manage the paths/aliases the user explicitly listed

**Implementation:** arrays and objects are filtered automatically. For arrays of objects declare the identifying
field with `key` so a changed item is planned as a modification:
```typescript
parameterSettings: {
  aliases: { canModify: true, key: 'alias' },
}
```

### Stateful Mode (Opt-in)
- Framework manages **complete state** of resource
- Tracks what changed over time (additions/removals)
- Uses `StatefulParameter` classes with `add()`, `modify()`, `remove()` methods
- Example: Homebrew formulae - track all installed packages

**Implementation:**
```typescript
parameterSettings: {
  formulae: { stateful: new FormulaeParameter(), order: 2 },
}
```

## Schema Validation

Schemas are written in **Zod** (single source of truth: the config type is inferred and the JSON Schema sent to the
CLI/editor is generated from it). Do not add `*-schema.json` files or hand-written config interfaces.

```typescript
export const schema = z.object({
  field: z.string().describe('What this field does.'),
  optional: z.boolean().optional().describe('What this flag does.'),
  items: z.array(z.object({
    name: z.string().describe('Item name.'),
  })).optional().describe('Items to manage.'),
}).meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/my-resource/README.md' })
  .describe('My resource description.')

export type MyConfig = z.infer<typeof schema>

getSettings() {
  return { schema }
}
```

Rules:
- **Every field (including nested fields) needs a `.describe()`.** The build fails on undocumented fields
  (`findUndescribedFields` from plugin-core).
- Put `.describe()` / `.meta()` **after** checks like `.min()`, `.regex()`: Zod drops metadata when a check is chained
  after it (the build check catches this).
- `.refine()` / `.superRefine()` are enforced during validation, but they are not part of the JSON Schema shown in the
  editor, so also mention the rule in the description.
- Fields with `.default()` are optional for the user.

## Testing Strategy

### Unit Tests (`src/**/*.test.ts`)
- Fast tests for parsing, regex, data transformation
- No system calls
- Test individual functions in isolation

### Integration Tests (`test/**/*.test.ts`)
- Full lifecycle tests against real system
- Uses `PluginTester.fullTest()` from `@codifycli/plugin-test`
- Tests create → modify → destroy flow
- Includes validation callbacks
- **Always use `testSpawn` from `@codifycli/plugin-test` for shell commands in validation callbacks.** `testSpawn` sources the user's shell RC (`.zshrc`, `.bashrc`) before running the command, so PATH and shell aliases are available — just like a real terminal session. Never use `execSync` in integration tests.
- **Claude must never execute these locally.** They install/uninstall real system packages and can corrupt the user's dev environment. The user runs these themselves in a disposable VM — Claude should only write/edit the tests and let the user run them.

**Integration Test Pattern:**
```typescript
import { PluginTester, testSpawn } from '@codifycli/plugin-test'

await PluginTester.fullTest(pluginPath, [
  { type: 'alias', alias: 'my-alias', value: 'ls -l' }
], {
  validateApply: async () => {
    // Verify resource was created
  },
  testModify: {
    modifiedConfigs: [{ type: 'alias', alias: 'my-alias', value: 'pwd' }],
    validateModify: async () => {
      // Verify modification succeeded
    }
  },
  validateDestroy: async () => {
    // Verify resource was removed
  }
})
```

### Test Setup (`test/setup.ts`)
- Global `beforeAll` saves shell RC state and ensures prerequisites (Xcode, Homebrew on macOS)
- Global `afterAll` restores shell RC to original state
- Platform-specific setup using `TestUtils`

## Framework Utilities

The `@codifycli/plugin-core` framework provides:

**Shell/PTY Access:**
```typescript
const $ = getPty()

// Safe spawn (never throws, returns status)
const { data, status } = await $.spawnSafe('command')
if (status === SpawnStatus.ERROR) { /* handle */ }

// Regular spawn (throws on error)
const { data } = await $.spawn('command', {
  interactive: true,
  cwd: '/path',
  requiresRoot: true,
  env: { VAR: 'value' }
})
```

**Shell RC sourcing differs by lifecycle method.** During `refresh`, the framework uses a `BackgroundPty` that automatically sources the user's shell RC, so PATH and shell functions are available without any extra options. During all other lifecycle methods (`create`, `modify`, `destroy`), the RC is **not** sourced automatically — pass `{ interactive: true }` when the command needs PATH entries or shell aliases that come from the RC file (e.g. a tool that was just installed by adding itself to `.zshrc`).

```typescript
// refresh — shell RC sourced automatically, no option needed
const result = await $.spawnSafe('my-tool --version')

// create/modify/destroy — must opt in to get sourced shell
await $.spawn('my-tool configure', { interactive: true })
```

**`interactive: true` vs `stdin: true`** — these are distinct options:

- `interactive: true` — passes `-i` to the shell so it sources the user's RC file (`.zshrc`, `.bashrc`). Use this when the command needs PATH entries or shell aliases from the RC. It does **not** allow the user to type input.
- `stdin: true` — connects the user's terminal stdin directly to the spawned process. Use this when the command requires real user input (e.g. browser-based OAuth prompts, interactive wizards, password entry). Without this flag, interactive prompts will hang.

```typescript
// Command needs PATH from shell RC but no user input
await $.spawn('my-tool configure', { interactive: true })

// Command requires the user to interact with it directly (e.g. browser login flow)
await $.spawn('gh auth login --web', { interactive: true, stdin: true })
```

**AppleScript (`osascript`) needs `ensureAutomationPermission()` first** (`src/utils/automation-permission.ts`). macOS
asks once per terminal whether it may control the target app, in a dialog outside the terminal, and the command hangs
until it's answered. The helper sends a harmless test command and, when it doesn't answer within a second, shows the CLI's
"waiting for you" panel (the press-key prompt, `src/utils/wait-prompt.ts`) pointing at the dialog. The command's result
says what they clicked. Pass `onDenied: 'ask'` (waits for them to fix it in System Settings, also during a plan),
`'throw'`, or `'return'` when the resource can do without it. In AppleScript, prefix variables with `codify`
(`codifyVm`): a short name like `st` can clash with a term of the app's dictionary and the script won't compile. `automation-permission.test.ts`
fails when a resource folder runs `osascript` without it.

**Never use `sudo` inside `$.spawn` or `$.spawnSafe`.** Use `{ requiresRoot: true }` in the options instead. The framework handles privilege escalation through the parent process.

```typescript
// Wrong
await $.spawn('sudo rm -f /usr/local/bin/ollama');

// Correct
await $.spawn('rm -f /usr/local/bin/ollama', { requiresRoot: true });
```

**Output:** plugin stdout is command output. The CLI prints it only in verbose runs; otherwise it previews the last
lines under the resource being applied (the user can type into or stop the command). Messages for the user go through
`Utils.log()` from plugin-core (stderr, always shown), so keep them for what the user should know about: files Codify
edits (shell RC files, `~/.ssh/config`, aliases, PATH), something kept or skipped on purpose ("Skipping installing X
because it was already installed externally"), or a side effect beyond the config (installing a dependency). Don't log
progress or success ("Installed formula: jq", "Installing Docker..."): the CLI's progress view already shows it. Never use `console.log`:
nobody sees it (`src/utils/console-log.test.ts` fails). `codifySpawn` registers its commands with `RunningCommands`
(the CLI prints `Running command: ...` and can stop them) and sends their stdout and stderr to stdout.
`MIN_SUPPORTED_CLI_VERSION` (`src/index.ts`) keeps older CLIs, which show all plugin stdout, from getting this plugin.

**Long output you parse goes through a file.** During an apply each command runs in its own PTY, and node-pty gives the
reader 200 ms after the shell exits before closing it, so the end of a long output is sometimes lost (2 runs in 20 of
`nvm ls-remote`, where the newest releases are last). Read lists of hundreds of lines with `spawnToFile(command, options)`
(`src/utils/spawn-to-file.ts`), which sends stdout to a temporary file. Short outputs (a version, a path) are fine.

**File Operations:**
```typescript
await FileUtils.addToStartupFile(lineToAdd)
await FileUtils.addToShellRc(lineToAdd)
await FileUtils.addPathToPrimaryShellRc(pathValue, prepend)
await FileUtils.removeLineFromFile(filePath, lineContent)
await FileUtils.fileExists(path)
await FileUtils.dirExists(path)
```

**OS Detection:**
```typescript
Utils.isMacOS()
Utils.isLinux()
Utils.isWindows()
```

**Package Installation:**

Always use `Utils.installViaPkgMgr(pkg)` from `@codifycli/plugin-core` to install system packages. This is platform-agnostic and automatically dispatches to the correct package manager (Homebrew on macOS, apt on Debian/Ubuntu, etc.). Never hardcode package manager calls like `brew install`, `apt-get install -y`, or `sudo apt install` in resource code — not even inside macOS-only branches.

The function accepts an optional `PkgMgrOptionsMap` (second arg) for per-PM flags, and an optional `forcePackageManager` (third arg) to skip OS detection:

```typescript
import { Utils, PackageManager } from '@codifycli/plugin-core';

// Auto-detect OS — works on macOS (brew) and Linux (apt/dnf/etc.)
await Utils.installViaPkgMgr('curl');
await Utils.uninstallViaPkgMgr('curl');

// Force brew for a macOS-only formula resource
await Utils.installViaPkgMgr('syncthing', undefined, PackageManager.BREW);
await Utils.uninstallViaPkgMgr('syncthing', undefined, PackageManager.BREW);

// Force brew + cask for a macOS GUI app
await Utils.installViaPkgMgr('cursor', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
await Utils.uninstallViaPkgMgr('cursor', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);

// Auto-detect OS but pass custom flags per PM
await Utils.installViaPkgMgr('github-cli', {
  [PackageManager.APT]: { flags: ['--allow-unauthenticated'] },
  [PackageManager.DNF]: { flags: ['--repo', 'gh-cli'] },
});

// Wrong — direct brew calls are forbidden even in macOS-only code
await $.spawn('brew install syncthing', { ... });
await $.spawn('brew install --cask cursor', { ... });
```

This applies to prerequisite checks too. When a resource needs a system dependency (e.g. `curl`, `git`, `make`), always install via `Utils.installViaPkgMgr` rather than spawning a package manager directly.

**Downloads — never run `curl` or `wget` directly.** Minimal Linux installs (Debian/Ubuntu server and container
images, fresh VMs) ship neither. Use the helpers in `src/utils/download.ts`:

```typescript
// A file: Node's fetch with retries, so it needs nothing installed. requiresRoot puts it in a root owned folder.
await downloadFile(url, path.join(temporaryDir, 'tool.tar.gz'));
await downloadFile(keyUrl, '/etc/apt/keyrings/tool.asc', { requiresRoot: true }); // apt reads .asc keys, no gpg needed

// A `curl -fsSL <url> | sh` installer: installs curl first (the scripts download with it), then runs the script
await runInstallScript('https://example.com/install.sh', { shell: 'bash', args: ['-y'], env: { FOO: '1' }, interactive: true });
```

`src/utils/download.test.ts` fails when a resource runs curl or wget. Code that only runs on macOS (which always has
`/usr/bin/curl`) can be added to its `ALLOWED` list.

**Linux distributions.** Resources support Debian-based (apt), Red Hat-based (dnf, yum) and Arch-based (pacman: Arch,
Manjaro, EndeavourOS, CachyOS) systems. Check the family with `Utils.isDebianBased()`, `Utils.isRedhatBased()` and
`Utils.isArchBased()`, or ask `Utils.getPackageManager()`. When a package is named differently on a package manager,
pass the name in that manager's options instead of branching:

```typescript
await Utils.installViaPkgMgr('gh', { [PackageManager.PACMAN]: { packageName: 'github-cli' } });
```

- Resources install from Arch's official repositories, never the AUR (snapd, Cursor and Microsoft's VS Code are AUR
  only: `snap` refuses with an explanation, Cursor uses its AppImage, VS Code and the JetBrains IDEs their tarballs).
  AUR packages are only installed when the user lists them in the `aur` resource (yay or paru, installed from the AUR's
  prebuilt `-bin` packages with `makepkg` + `pacman -U`). The helper runs sudo itself, so it gets the terminal
  (`stdin: true`); makepkg refuses to run as root. The CLI asks before installing AUR packages declared in templates.
- A third-party pacman repository is a section of `/etc/pacman.conf`: use `src/utils/pacman-repo.ts`
  (`addPacmanRepo` / `removePacmanRepo` / `updatePacmanConf`) and install with `{ [PackageManager.PACMAN]: { sync: true } }`
  so the new repository's database is downloaded (sublime-text does this).
- plugin-core upgrades an Arch system (`pacman -Syu`) on the first install of a run: Arch doesn't support partial
  upgrades. Never run `pacman -Sy <pkg>`.
- The **Test (Arch Linux)** workflow runs integration tests in the `archlinux` container as a user with passwordless sudo
  (`gh workflow run run-tests-arch.yaml --ref <branch> -f tests='pacman gcc'`). There is no systemd there, so resources
  that start services (docker, syncthing) aren't in its default list.

**Imports — `Utils` from plugin-core vs local utils:**

Always import `Utils` from `@codifycli/plugin-core`, not from `../../utils` or `../../../utils`. The local `src/utils/` module contains macOS-specific helpers (`findApplication`, `isArmArch`, `isRosetta2Installed`, `downloadUrlIntoFile`, etc.) that are only needed when those specific capabilities are required. For everything else — OS detection, package management, shell utilities — use the plugin-core `Utils`.

```typescript
// Correct
import { Utils } from '@codifycli/plugin-core';

// Only use local utils when you specifically need macOS/spotlight helpers
import { Utils as LocalUtils } from '../../../utils/index.js';
```

## Build Process

The build process (`scripts/build.ts`) does:

1. Removes `dist/` folder
2. Runs Rollup to compile TypeScript → ES modules
3. Reads every resource's schema and metadata with `describeResources()` from plugin-core, straight from
   `createResources()` (no CLI, IPC or shell). `requires` is kept per OS, so the metadata is the same whatever OS builds
4. Merges each resource schema with base `ResourceSchema`
5. Rebuilds with Rollup → CommonJS
6. Writes `dist/schemas.json` containing all resource schemas

The `dist/schemas.json` file is used by the CLI for validation and documentation.

## Deploy Process

GitHub: Actions → Deploy (any branch, optional version), or comment `/deploy <version> [overwrite]` on a pull request (`deploy-comment.yaml` runs Deploy on the pull request's branch and replies with the run; write access and same-repo branches only). A production deploy from main also tags the commit `<version>` and drafts a GitHub release with `dist/index.js` attached (`github_release` input: draft, tag or none; publish the draft by hand). When a production deploy from main runs with no version and package.json's version is already deployed or tagged, it bumps past the newest release (`bump` input: minor by default, patch, major, or none to fail instead), commits `Release <version>` to main and deploys that commit. The push uses `DEFAULT_PLUGIN_RELEASE_TOKEN` from `DEPLOY_SECRETS` (an org admin's fine-grained token, set up in codify-infrastructure), since the ruleset on main only lets org admins skip its required checks.

`dist/schemas.json` includes the CLI's core config blocks (project, template, variable, notice), copied from the installed
`@codifycli/schemas` (`scripts/core-schemas.ts`). Dependabot checks npm daily and bumps `@codifycli/*` packages in one
pull request (the `codify` group), so merge it before a release. When a newer schemas version is out, the deploy only
warns.

Deployment (`scripts/deploy.ts`) uploads the built plugin to Cloudflare R2:
- Production: `plugins/{name}/{version}/index.js`
- Beta: `plugins/{name}/beta/index.js`

### Automated releases

Two scheduled Claude tasks merge and deploy their own pull requests, without waiting for review (Kevin authorized
this):

- **Daily additions** (new resources and templates) bump the **minor** version. **Nightly test fixes** bump the
  **patch** version.
- Bump `version` in `package.json` and `package-lock.json` in the pull request, starting from the higher of
  `package.json` and the newest git tag (the tag can be ahead when a version was typed into Deploy). Merge `main` into
  the branch right before merging and bump again if the version moved.
- Merge only when the integration tests of the resources the change adds or touches pass on Linux and macOS, run with
  the `tests` input of the Test all workflows (never the whole suite), and the pull request's checks are green. On a
  failure, fix the cause and rerun the same tests; never skip or weaken a test. After 5 rounds that still fail, leave
  the pull request open and say what blocks it.
- Deploy from `main` after the merge, tag only: `gh workflow run deploy.yaml --ref main -f github_release=tag`
  (no version input: Deploy uses `package.json`). The deploy also publishes the templates in `templates/` (see
  Templates below): check its "Publish the templates" step and the template pages.

## Templates (`templates/`)

The official templates are kept here, one folder each, and this repository is their source of truth.
`templates/README.md` explains the files; the `create-template` skill has the rules for writing them.

- `templates/<profile>/<name>/` is published as `@<profile>/<name>`: `codify` for Codify's own templates,
  `github-projects` for setups of a popular open source project (clone, build and run it). A bare name (`nodejs`) means
  `@codify`. Each profile belongs to its own organization, and a template is published as the owner of its dashboard
  document, so the document's owner decides the profile: the sync refuses a document owned by someone outside the
  folder's profile, or one already published as another template.
- `codify.jsonc`: the config with its comments, `template.json`: display name, short description, `version`, category,
  tags, changelog and the dashboard `documentId`, `README.md`: the long description on the page.
- **`documentId` is required.** A new template gets a pre-generated one (`node -p "crypto.randomUUID()"`), and the first
  sync creates the dashboard document with that id (the API worker creates a missing document only for a template that
  isn't published yet), so nothing has to be copied back from the sync's log.
- **Every change needs a higher `version`** in `template.json`. The sync publishes that version when the config or
  the page changed and refuses an unchanged version; templates that didn't change are left alone.
- **Sync**: `scripts/sync-templates.ts` (`npm run templates:sync -- [names...] [--dry-run]`) sends each template to
  the API worker's `PUT /v1/templates/:name` (codify-infrastructure) with `TEMPLATE_SYNC_API_KEY`. The worker writes
  `codify.jsonc` into the template's dashboard document (edits made on the dashboard are overwritten) and publishes
  as the document's owner, with the same checks as the dashboard.
- **Released with the plugin**: a production deploy from main (`deploy.yaml`) ends by syncing every template, after
  the registry has the deployed resources. A template's systems (`registry_templates.os`) and search text are worked
  out from the registry when it's published, and a resource type the registry doesn't know yet counts as running
  anywhere, so templates that use new resources must go out after them. Put new resources and the templates that use
  them in the same pull request; the deploy publishes both.
- **Workflow** `.github/workflows/sync-templates.yaml`: pull requests touching `templates/` get a dry run of the
  changed templates. Pushes to main that only change templates (no `src/`) sync them right away; pushes that also change
  `src/` are left to the deploy. Actions > Sync templates > Run workflow syncs all or some (`templates` input) with an
  optional dry run.
- `src/templates.test.ts` checks every template offline (metadata, the config parses, no saved secrets, included
  `@codify` and `@github-projects` templates have a folder). It doesn't validate resource parameters yet: use
  `validate_codify_config`.
- **Test templates** (`.github/workflows/test-templates.yaml`, `scripts/test-template.ts`): templates with a
  `test.json` are applied on clean Linux and macOS runners with the plugin built from the branch, planned again
  (nothing may change), then checked with the commands of their `test.json`. Nightly, on pull requests that change a
  template, and by hand: `gh workflow run test-templates.yaml --ref <branch> -f templates=langfuse`, or a pull request
  comment `/test-templates langfuse meetily [linux|macOS]` (`all` for every template; `test-templates-comment.yaml`,
  write access only). A bare name is looked up in every profile (`testRefOf`).
  macOS runners have no Docker: `skip.macOS` leaves those blocks out there. Never run `scripts/test-template.ts` without
  `--dry-run` on your own machine.
- Deleting a folder doesn't unpublish the template: remove it on the dashboard. Moving a template to another profile
  is a data change (the template row and its document's owner, like codify-dashboard's
  `scripts/move-github-projects-templates.ts`) together with moving its folder.

## Completions System

The Codify Editor supports auto-complete for certain resource parameters (e.g. Homebrew formula names, Node.js versions). The values are pre-fetched by the **Completions** GitHub Actions workflow (`.github/workflows/completions.yml`), which checks out the repo and runs `scripts/run-completions.ts` straight from source. There is no build or deploy step: a completion script is live once it is on `main`.

### Adding completions for a parameter

1. Create `src/resources/<category>/<resource>/completions/<resource-type>.<jsonpath>.ts`
2. Export a default async function returning `Promise<string[]>` — fetch the values, return them, nothing else.
   It runs in Node on a GitHub Actions runner, so it can call HTTP APIs **or** run a CLI (install the tool in the
   script if the runner doesn't ship it). Throw on failure; an empty list is also treated as a failure and the
   existing completions are kept.
   - When the source can list the values most used first (download counts, install analytics), return
     `byPopularity(values)` from `src/utils/completions.ts` in that order. The position is stored as `popularity`: an
     empty field suggests the most used values first (homebrew: gh, node, awscli...), and search results that match
     equally well are ordered by it. Without it, package lists are suggested alphabetically. Version lists return a
     plain array (the database orders them newest first)
3. The filename encodes both the resource type and the JSONPath of the parameter:
   - Everything **before the first dot** = `resource_type` (the resource **id**, e.g. `homebrew`)
   - Everything **after the first dot** = JSONPath expression (e.g. `$.formulae`)
   - Examples:
     - `homebrew.$.formulae.ts` → `resource_type=homebrew`, `parameter_path=$.formulae`
     - `nvm.$.nodeVersions.ts` → `resource_type=nvm`, `parameter_path=$.nodeVersions`
     - `codex.$.config.model.ts` → `resource_type=codex`, `parameter_path=$.config.model`
4. For parameters **nested inside array items** (e.g. a property on each object in an array), use `[x]` in the filename to encode the `[*]` array wildcard (`[*]` is a glob pattern in import paths); the runner translates it to `[*]`:
   - `ios-simulators.$.simulators[x].deviceType.ts` → `parameter_path=$.simulators[*].deviceType`
5. For **mirror completions** — where a parameter's suggestions should reflect the current value of a sibling parameter on the same resource — export a plain object instead of a fetch function:
   ```typescript
   // xcodes.$.selected.ts — offers whatever the user typed in xcodeVersions
   export default { mirrorParameter: '$.xcodeVersions' } as const;
   ```
   The runner writes a single metadata row (with `mirror_parameter_path` set and no `value` rows). The dashboard reads this and serves completions client-side from the resource's current config — no DB query needed.
6. Scripts run on the Linux job by default. If a script needs a macOS only tool (`xcrun simctl`, `xcodes`, ...), add
   `export const runner = 'macos'` to run it on the macOS job instead.
7. For GitHub REST API calls use `githubApiHeaders()` from `src/utils/github-api-headers.ts`; unauthenticated calls
   are rate limited on shared runners.
8. When the values are few and rarely change (AWS output formats, common PATH folders), export the list itself instead of a
   function: `export default byPopularity(['a', 'b'])`. Lists several resources use are in `src/utils/completion-lists.ts`.
9. Fetch with `fetchJson` / `fetchText` / `fetchBytes` from `src/utils/fetch-list.ts` (they fail with the address and
   status instead of parsing an error page). Shared sources: `github-search.ts`, `mise-versions.ts`, `rpm-packages.ts`,
   `ai-models.ts` and `os-images.ts` in `src/utils/`.
10. Values only the user's machine knows (their AWS profiles, kubectl contexts) are a `suggest` hook on the parameter
    instead of a completion file. `suggestLines(command, query)` (`src/utils/suggest-lines.ts`) covers commands that print
    one per line.
11. Check it with a dry run (fetches only, writes nothing — safe to run locally):

```bash
npm run completions:dry-run                        # every script for this OS
npm run completions:dry-run -- --only homebrew     # only files whose path contains "homebrew"
```

**What can't have completions.** The dashboard follows `properties` and `items` only, so a field inside an `anyOf` (the
entries of `mcpServers`) never shows them, and numbers would be saved as text. `src/utils/completion-files.test.ts` fails
for both, and for fixed values the parameter's pattern rejects. Leave out secrets and what is unique to the user (names,
emails, ids).

### How it fits together

```
src/resources/**/completions/*.ts   ← per-parameter scripts (a function, a fixed list or { mirrorParameter })
        ↓  discovered at run time (glob + import), no codegen
scripts/run-completions.ts          ← fetches, then writes resource_parameter_completions (D1, through the Codify API)
        ↑  run by
.github/workflows/completions.yml   ← daily at 06:23 UTC + manual runs (deploys don't trigger it)
                                       linux job (default), macos job only when a script sets runner = 'macos'
```

- Every fetch is retried (connection errors, 429 and 5xx, after 2, 10 and 30 seconds). A source that is still down keeps
  its stored values and only warns: the run fails when the same source failed 3 full runs in a row (the counts are kept
  in the Actions cache), or when writing to Supabase fails. Runs with `only` and dry runs fail on any error.
- Lists that didn't change aren't written again. Fetched values the parameter doesn't accept are dropped and logged.
- Full runs on `main` delete stored lists that no longer have a script (`--prune`), ex: after a parameter was renamed. The
  old list stays while the channel's released resource still has the old parameter.
- Scheduled runs and manual runs on `main` write to both beta (`prerelease = true`) and production. Manual runs on
  any other branch only ever write to beta, whatever channel is selected.
- A resource that isn't in the registry for a channel yet (e.g. merged but not released) is skipped for that channel.
- The workflow writes through the Codify API (`PUT /v1/registry/completions`, codify-infrastructure) with `TEMPLATE_SYNC_API_KEY` from the `DEPLOY_SECRETS` repository secret. D1 is the source of truth for completions; Supabase's copy isn't written any more.
- To regenerate on demand: GitHub → Actions → **Completions** → **Run workflow**. Pick the branch, the channel and
  optionally `only` (e.g. `homebrew`) to rerun a subset, or tick `dry_run` to only fetch.

## Key Patterns

### allowMultiple Configuration

**Simple boolean:**
```typescript
allowMultiple: true
```

**With identifying parameters:**
```typescript
allowMultiple: {
  identifyingParameters: ['path']  // Each unique 'path' = different resource
}
```

**With custom matcher and auto-discovery:**
```typescript
allowMultiple: {
  matcher: (desired, current) => desired.directory === current.directory,
  async findAllParameters() {
    // Discover all instances on system
    return [{ directory: '...' }, ...]
  }
}
```

### Parameter Settings

Only declare what the schema can't express. `array`/`object` types are inferred from the schema; declare
`directory`/`version` types, sensitivity, identity keys, defaults and stateful parameters.

```typescript
parameterSettings: {
  // Boolean setting (not tracked in state)
  skipAlreadyInstalledCasks: { type: 'boolean', default: true, setting: true },

  // Directory path (~ expansion + path aware comparison). Suggests the folders under what's typed
  directory: { type: 'directory' },

  // File path (same expansion and comparison as directory). Suggests files and folders under what's typed: use it for
  // keys, settings zips, symlink targets, anything that points at a file
  keyFile: { type: 'file' },

  // Your own suggestions from the user's machine (CLI prompts, the dashboard when a CLI is connected):
  // what they typed and the other values of the resource being edited
  profile: { suggest: async (query, parameters) => readAwsProfiles() },

  // Modifiable array of directories
  paths: { canModify: true, itemType: 'directory' },

  // Array of objects identified by a field. Drives stateless filtering + modify detection.
  envFiles: { canModify: true, key: 'name' },

  // Nested settings use typed paths (they autocomplete; typos fail to compile).
  // `[*]` = every array element, `.*` = every record value. Only use them when a nested value needs a setting.
  'envFiles[*].contents[*].value': { isSensitive: true },
  'symlinks[*].path': { type: 'directory' },

  // Stateful parameter, asked on `codify apply homebrew` and offered item by item on `codify destroy homebrew`
  formulae: { stateful: new FormulaeParameter(), order: 2, primary: true, destroyItems: true },
}
```

- Mark secrets with `isSensitive`. If only part of a value is secret (env vars, headers, tokens inside a settings
  object), mark the nested path rather than the whole parameter.
- Nested paths only accept `type`, `isSensitive`, `isEqual`, `itemType`, `isElementEqual`, `key` and
  `filterInStatelessMode`. `default`, `transformation`, `canModify`, `setting`, `stateful`, `order`, `primary` and
  `destroyItems` are top level only.
- Custom `isEqual`/`isElementEqual` must be functions. Reuse the built in comparisons via `ParameterEquals` (e.g.
  `ParameterEquals.directory`).

### Stateful Parameters for State-Bearing Parameters

If a parameter has its own independent state on the system (e.g. a list of installed packages, a JSON settings file, a set of config keys), implement it as a `StatefulParameter` rather than handling it inline in `create`/`modify`/`destroy`. This keeps the main resource class clean and gives the framework full visibility into the parameter's lifecycle.

**Rule of thumb:** if you find yourself reading current state, diffing, and writing back inside `modify()` on the resource, it should be a `StatefulParameter` instead.

```typescript
export class MyParameter extends StatefulParameter<MyConfig, ValueType> {
  getSettings(): ParameterSetting { ... }
  async refresh(desired, config): Promise<ValueType | null> { /* read current state */ }
  async add(value, plan): Promise<void> { /* apply from scratch */ }
  async modify(newValue, previousValue, plan): Promise<void> { /* diff and update */ }
  async remove(value, plan): Promise<void> { /* clean up */ }
}
```

```typescript
// Wrong — inline state management clutters the resource
async modify(pc, plan) {
  if (pc.name === 'settings') {
    const current = JSON.parse(await fs.readFile(settingsPath, 'utf8'));
    await fs.writeFile(settingsPath, JSON.stringify({ ...current, ...pc.newValue }));
  }
}

// Correct — delegate to a StatefulParameter
parameterSettings: {
  settings: { stateful: new SettingsParameter(), order: 1 }
}
```

### destroyItems for Package and Version Managers

Resources whose destroy removes more than the config declares (homebrew uninstalls every formula, nvm every Node
version, rustup every cargo package) mark the array parameters holding those items:

```typescript
parameterSettings: {
  formulae: { stateful: new FormulaeParameter(), primary: true, destroyItems: true },
  casks: { stateful: new CasksParameter(), primary: true, destroyItems: true },
},
```

`codify destroy` then asks which items to remove, or the resource itself, and removes the chosen items with the stateful
parameter's `removeItem()` (or `modify()` for plain array parameters).

Package managers that are never removed themselves (apt, dnf, yum, npm, pip) also set `destroy: { mode: 'itemsOnly' }`:
destroying them removes their packages instead, and the CLI doesn't offer to remove the package manager. Mark the item
parameters of every resource that manages a list of packages or versions, so users can always remove a single one.
`destroy: { mode: 'never' }` is for resources that can't be destroyed and have no items.

### Primary parameters

Mark the optional parameters most people set with `primary: true` (the items people install with a package manager,
the user name and email of git, the default version of a version manager: `global`, xcodes' `selected`). Required parameters are always primary and can't be marked.

`codify apply <type>` asks for them when the resource is applied by name, never for resources in a config file, and the
user can leave them empty. The dashboard's editor shows the required and primary parameters first and the others under
"More options". Leave out settings and tuning flags, and parameters that only make sense with others (a `oneOf` asks for
those already). The CLI suggests values from the parameter's completions, so prefer parameters that have a completions
file. Every `destroyItems` parameter is primary (or required). Markdown fields
(`.meta({ contentMediaType: 'text/markdown' })`) can be primary: the dashboard shows an editor and the CLI skips them.

`src/resources/primary-parameters.test.ts` fails when a resource with optional parameters marks none of them. When none
fits (IDEs, docker), add the resource to `NO_PRIMARY_PARAMETERS` there.

### Parameter Labels

The CLI shows parameters with labels made from their names (`nodeVersions` => "Node versions", `sshKeyPath` =>
"SSH key path", `backoffMs` => "Backoff (ms)"). When that reads wrong, set a title on the field:
`.meta({ title: 'CLAUDE.md' })`. The dashboard's forms use the same title.

### Version Keywords and Ranges

Every parameter with `type: 'version'` (or a list with `itemType: 'version'`) is matched by plugin-core (3.4+):
release numbers by segment (`1.10` is any 1.10.x), npm style ranges (`>=1.4`, `^22`) and the keywords `current`
(whatever is installed), `latest` and `lts` (the newest (LTS) release, rolling). After refresh, plugin-core reports an
installed version that fits the config with the config's wording, so plan converges and `codify import` keeps a range
the system fits (one it doesn't becomes the installed version). Optional hooks on the parameter let plans look
releases up (plugin-core caches the answers for an hour and starts `latest` / `lts` lookups during refresh):

| Hook | What it adds |
|---|---|
| `releases: (config) => string[] \| { versions, lts?, latest? }` | resolves ranges and partial versions; answers the other questions when their hook is missing |
| `latest: (config) => string` | `latest` upgrades, cheaply. Without any hook `latest` installs once and is kept like `current` |
| `exists: (version, config) => boolean` | a release that doesn't exist fails the plan instead of the apply |
| `lts: true` (from `releases`) or `(config) => string` | the `lts` keyword; without it `lts` fails validation |

A lookup that fails (offline, or the tool that lists releases isn't installed yet) doesn't fail the plan: plugin-core
resolves the value again right before applying it. Refresh only reports what's installed. Terraform has all hooks
(HashiCorp's API for `latest` / `exists`, its `index.json` for `releases`).

| In the config | Plan | Import |
|---|---|---|
| `1.10.3` / `1.10` | install it if it's missing | kept if installed, else the installed version |
| `>=1.4` | nothing if an installed version fits, else install the newest (LTS) release inside it | kept if something fits, else the installed version |
| `current` | nothing if anything is installed, else install the newest LTS (else newest) release | kept if anything is installed |
| `lts` / `latest` | upgrade when a newer release is out | kept while on the newest, else the installed version |

Destroy (and `codify uninstall` of a template) removes the version an entry matched, also for `current` and ranges.

When a resource manages a list of installed versions (nvm, fnm, pyenv, rbenv, goenv, asdf-plugin, xcodes), extend
`VersionsParameter` from `src/utils/versions-parameter.ts` instead of `ArrayStatefulParameter`. It gives plugin-core
`latest` / `lts` hooks from `resolveAlias`, so plugin-core labels and caches; subclasses only describe how to talk to
their CLI.

**`latest` / `lts` are rolling:** every plan resolves a keyword to the newest release available right now. If that
release isn't installed, the plan proposes installing it (older installs are kept). Once installed, `refresh()`
relabels it with the keyword so the plan converges. Import without a config returns concrete versions. `current` and
ranges are met by any installed version that fits; when none does they install through `lts` (else `latest`), or
through `listAvailable()` for a range when the subclass implements it (needed for ranges with an upper bound, like
`^20`).

```typescript
export class MyVersionsParameter extends VersionsParameter<MyConfig> {
  protected readonly supportedAliases = ['latest'] as const; // add 'lts' only if the ecosystem has LTS releases

  constructor() { super('myVersions'); } // the config key, used to avoid uninstalling versions still needed

  protected async listInstalled(config) { /* concrete installed versions, or null */ }
  protected async resolveAlias(alias, installed, config) {
    /* concrete version the keyword points to now; fall back to installed versions when offline */
  }
  protected async installVersion(version, config) { /* always a concrete version */ }
  protected async uninstallVersion(version, config) { /* always a concrete version */ }
  // optional: partial matching (22 -> 22.11.0). Default is exact. matchVersionPrefix() is a ready made helper.
  protected async matchInstalled(desired, installed, config) { ... }
}
```

- **Pass `{ interactive: true }` to every spawn in `listInstalled` / `resolveAlias` / `matchInstalled`.** The base class
  also calls them during apply (to resolve a keyword before installing or uninstalling), where the shell RC is not
  sourced, so without it the version manager isn't on PATH and resolution fails with "Unable to resolve".
- Build the schema with `versionsArraySchema(supportedAliases, description)` from `src/utils/version-aliases.ts`. It
  rejects keywords the resource doesn't support and documents them.
- Pure helpers (`normalizeVersions`, `newestVersion`, `isStableVersion`, `matchVersionPrefix`) are unit tested in
  `src/utils/version-aliases.test.ts`; add parsing tests next to them rather than in integration tests.
- The sibling global/default parameter extends `GlobalVersionParameter` (`src/utils/global-version-parameter.ts`) and
  only implements `readGlobal` / `setGlobal` / `remove`. It resolves keywords through the versions parameter so both
  always agree on what a keyword means. `current` keeps the default unless a range of the versions list rules it out
  (templates write the tool's minimum there, `[">=22.12"]`): then the newest installed version inside the ranges
  becomes the default. Build its schema with `globalVersionSchema(supportedAliases, description)`.
- The completions runner adds the keywords of version parameters with hooks (`current`, `latest`, and `lts` when there's
  an `lts` hook; the CLI leaves `current` out of its suggestions and the dashboard ranks it after `lts` / `latest`). The
  global's completions should mirror the versions parameter (`{ mirrorParameter: '$.<versions>' }`) so the keywords
  carry over.
- Completion filenames must start with the resource **id** (`fnm.$.nodeVersions.ts`), not the folder name.

### defaultConfig and exampleConfigs

Every resource should have a `defaultConfig` and `exampleConfigs`. These are surfaced in the Codify Editor to help users get started quickly.

**`defaultConfig`** — pre-fills the resource form with sensible starting values:
- Use Syncthing's/asdf's/AWS's own documented defaults where applicable
- For required fields with no sensible default (e.g. `deviceId`, `plugin`, `awsAccessKeyId`), use the placeholder string `'<Replace me here!>'`
- For optional array fields that default to empty (e.g. `plugins`, `aliases`, `paths`), set them to `[]`
- Omit fields that are purely user-specific (e.g. paths, names, credentials) — don't guess
- If the resource declares `operatingSystems: [OS.Darwin]` or `operatingSystems: [OS.Linux]` (i.e. only one OS, not both), do NOT add `os` to `defaultConfig` (it's not on the typed config interface). Instead, add the correct `os` value only to the config entries inside `exampleConfigs`. Skip entirely when the resource supports both OS.
- The `os` field values come from the `ResourceOs` enum in `@codifycli/schemas` (`../codify-schemas/src/types/index.ts`): use `'macOS'` for Darwin, `'linux'` for Linux, `'windows'` for Windows (e.g. `os: ['macOS']`, not `os: ['darwin']`).

**`exampleConfigs`** — up to two named examples (`example1`, `example2`):
- `example1`: a substantive example showing the most common real-world use case with meaningful configuration — not a trivial "just install it" with no parameters
- `example2`: either a more advanced single-resource variant, OR a multi-resource example that shows the full end-to-end setup (e.g. install the tool + configure it)
- Multi-resource examples (configs array with multiple types) are especially useful when the resource `dependsOn` another — show installing the dependency too
- Every example needs a `title` (short, noun-phrase) and a `description` (one sentence explaining what it does and why)
- Use realistic but obviously-placeholder values for sensitive fields (`'<Replace me here!>'`), not real credentials
- Don't add step-numbering ("Step 1 of 3") in descriptions — it doesn't make sense when viewed from a single resource page
- If the resource is OS-specific (only Darwin or only Linux), add the correct `os` value to each config entry in the example so the editor filters it correctly (e.g. `os: ['macOS']`)

**Structure:**
```typescript
import { ExampleConfig } from '@codifycli/plugin-core';

const defaultConfig: Partial<MyConfig> = {
  someField: 'sensible-default',
  optionalArray: [],
  // Add os: ['macOS'] or os: ['linux'] if operatingSystems is not [OS.Darwin, OS.Linux]
}

const exampleBasic: ExampleConfig = {
  title: 'Basic my-resource setup',
  description: 'One sentence explaining what this example does and who it is for.',
  configs: [{
    type: 'my-resource',
    someField: 'example-value',
    // Add os: ['macOS'] or os: ['linux'] if the resource is OS-specific
  }]
}

const exampleWithDependency: ExampleConfig = {
  title: 'Full my-resource setup',
  description: 'Install the prerequisite and configure my-resource in one go.',
  configs: [
    { type: 'prerequisite-resource' },
    { type: 'my-resource', someField: 'example-value' },
  ]
}

// Inside getSettings():
return {
  id: 'my-resource',
  // ...
  registry: {
    category: ResourceCategory.PACKAGE_MANAGERS,
    keywords: ['my-keyword'],
    defaultConfig,
    exampleConfigs: {
      example1: exampleBasic,
      example2: exampleWithDependency,
    },
  },
}
```

**When there is a shared multi-resource example** (e.g. the asdf full-install example used across `asdf`, `asdf-plugin`, and `asdf-install`): define it once in a separate `examples.ts` file in the resource folder and spread it into `exampleConfigs` using `...exampleSharedConfigs`. Use a consistent description across all three rather than per-resource step labels.

### Dependencies

Resources can declare dependencies on other resources:

```typescript
getSettings() {
  return {
    dependencies: ['ssh-key', 'git']  // Apply these first
  }
}
```

The framework automatically validates dependencies exist and orders execution. `dependencies` are soft: they only order
resources that are already in the config.

### Requires (Homebrew, Xcode Command Line Tools, curl, git, unzip)

Use `requires` for prerequisites that must exist. The CLI adds a default config for every required type the user didn't
declare (transitively) and applies it first, so on macOS `xcode-tools` is only installed when something needs it (ex:
`macos-settings` alone doesn't install it).

`requires` is a list (every OS) or a list per OS, keyed like a config's `os` field. Don't branch on the OS
(`Utils.isMacOS() ? [...] : []`): the build collects `requires` for every OS with `describeResources()` (plugin-core),
and the registry shows them per OS ("Requires homebrew on macOS and curl on Linux").

```typescript
getSettings() {
  return {
    id: 'uv',
    requires: { macOS: ['homebrew'], linux: ['curl'] }, // homebrew requires xcode-tools, so both are added on macOS
  }
}

requires: ['mise'],                                     // every OS
requires: { macOS: ['mise', 'xcode-tools'], linux: ['mise'] },
```

- `macOS: ['homebrew']`: the resource installs/uninstalls with brew on macOS (`Utils.installViaPkgMgr`, `PackageManager.BREW`).
- `macOS: ['xcode-tools']`: the resource runs `git`, `make`, a compiler or `/usr/bin/python3`, builds native
  code, or installs project dependencies (`project-install`). `action` requires nothing: a script that needs the Command Line Tools must add an `xcode-tools` resource itself (and `dependsOn` it). On a fresh Mac these are stubs that open an install dialog. `xcode-tools` doesn't exist on Linux.
- `linux: ['curl']`: the resource runs an install script (`runInstallScript`). The scripts download with curl and
  minimal Linux installs don't have it.
- `linux: ['git']`: the resource runs `git` on Linux (clones itself like rbenv and jenv, or clones repositories).
  The `git` resource installs it with the package manager. Minimal Linux installs don't have it.
- `linux: ['unzip']`: the resource unpacks a `.zip` on Linux (aws-cli, terraform, fnm, the JetBrains IDEs). The
  `unzip` resource installs it, like `curl` it is never removed.
- Resources that only write files, run `defaults` or download binaries/dmg/pkg require nothing.
- A required type is also applied before the resource, so don't repeat it in `dependencies`. `dependencies` stay a plain
  list on every OS: they only order resources that are in the config.
- `src/utils/requires.test.ts` reads every resource's requires with `describeResources()` and fails if a resource uses
  brew or git without requiring homebrew / xcode-tools on macOS, or on Linux runs an install script without requiring
  curl, git without requiring git, or unzip without requiring unzip.

### Virtual resources (node, java, python, ruby, go, cpp and other languages)

`node` (`src/resources/javascript/node/node.ts`) states a need instead of an installer: it extends plugin-core's
`RuntimeResource`, installs nothing itself and is resolved by the CLI before planning (the `resolve` message). It
resolves to nothing when `node --version` fits, else to a declared nvm, fnm or mise-tool (only the version added), a
provider that has the version, an installed one, then nvm. mise-tool is only installed with when declared (its versions
replace mise's global versions of node) and takes no ranges. Resources that order themselves after a Node.js installer
list `node` in their `dependencies` too. `codify refresh` and `codify import node` report the version on PATH
(plugin-core's `RuntimeResource.current`).

`java` (`src/resources/java/java/java.ts`) takes a release and an optional `distribution`. The probe reads
`java -version` (on macOS only after `/usr/libexec/java_home` finds a JDK: `/usr/bin/java` is a stub that offers an
install), and a distribution, when named, must match. It resolves to a declared mise-tool for java, a declared jenv
when OpenJDK fits, then mise-tool (`temurin-21` by default). mise-tool links the JDKs it installs on macOS into
`/Library/Java/JavaVirtualMachines` (`mise-tool/java-home.ts`, sudo) so java_home and IDEs find them.

`python`, `ruby` and `go` work like node (`RuntimeResource`): the runtime on PATH (`python3`, `ruby`, `go`), else a
declared provider, one that has it, an installed one, then the default. python: uv (only releases and `current`, written
as `3`; it never touches uv's default `python`), pyenv (ranges, `latest`), mise-tool when declared; default uv. ruby:
rbenv, mise-tool when declared. go: goenv, mise-tool when declared. None has LTS releases (`lts` is refused).
`latest` is looked up (`src/utils/runtime-releases.ts`: endoflife.date for Python and Ruby, go.dev for Go, nodejs.org
for node) so a release already installed anywhere counts.

`cpp` (`src/resources/cpp/cpp/cpp.ts`) is a plain `VirtualResource`: a compiler that works is enough (`compiler`: gcc,
clang or any). It is satisfied by `c++` / `g++` / `clang++` on PATH (macOS's `/usr/bin` stubs only with the Command
Line Tools; macOS's `g++` is Clang) or an installed xcode-tools, gcc or llvm, else resolves to the declared one, else
xcode-tools on macOS and gcc on Linux (llvm for clang on Linux). It never removes a compiler.

Languages with no version manager of their own in the plugin (lua, zig, erlang, elixir, gleam, kotlin, scala, clojure,
groovy, dart, flutter, julia, haskell (GHC), perl, crystal, nim) extend `MiseLanguageResource`
(`src/utils/mise-language.ts`): each file is a `MiseLanguage` spec (the command and its version regex, mise's tool name,
`requires`, an endoflife.date product for `latest`) and the base class has the settings, the probe and one provider,
mise-tool (`current` written as `latest`, no ranges). elixir and gleam require `erlang`; kotlin, scala, clojure and
groovy require `java` (its version is optional: any Java, else Java 25). `resource-declarations.ts` finds their ids in
the spec. rust, php, dotnet, deno and bun stay installers named after their language.

The integration test harness (`@codifycli/plugin-test`) plans resources
directly, so virtual resources have unit tests only.

### Return Semantics in refresh()

- `null` = Resource doesn't exist on system
- `{}` = Resource exists with no state to track
- Return `null` if refresh fails or resource not found

## Platform-Specific Development

### macOS Considerations
- File paths are case-insensitive
- Use `.toLowerCase()` when comparing paths in `allowMultiple.matcher()`
- Xcode Command Line Tools required for many operations
- Homebrew commonly used for package management

### Linux Considerations
- File paths are case-sensitive
- Multiple package managers (apt, yum, dnf, snap)
- Shell RC files vary by distribution

### Cross-Platform Patterns
- Always declare `operatingSystems` in `getSettings()`
- Use `Utils.isMacOS()`, `Utils.isLinux()` for platform-specific logic
- Use `FileUtils` for cross-platform file operations
- Test on both macOS and Linux when possible

## Documentation (README per resource)

Each resource has its own folder with a `README.md` next to its source; the README is the resource's documentation (the
registry links to it). A folder holds one resource: related resources go in subfolders named by their id
(`asdf/asdf-plugin/`, `github-cli/github-cli-auth/`), shared helpers stay in the parent folder.
`src/resources/readme.test.ts` fails when a resource has no README, the README's first line isn't `# <type>`, or a folder
declares two resources. `scripts/deploy.ts` refuses to deploy in the same cases.

The registry already shows the parameters (from the Zod schema, so put parameter details in `.describe()`), the default
config and the example configs. The README covers what they can't:

- `# <type>`, then the intro (see below).
- `## How it works`: what Codify runs on each OS, what is tracked between runs, keywords like `latest`, and a realistic
  JSON example (prefer `${{ secrets.user.NAME }}` over placeholder secrets).
- `## Destroying` when destroy does something notable (asks which items, deletes data, refuses to delete).
- `## Notes`: prerequisites, permissions, gotchas, links to related resources.

### Writing the docs

- **Assume the reader has never heard of the tool.** The first paragraph says what the tool is and why people use it
  (what asdf is, what a symlink is, what an SSH key is for). The second says what this resource does with it. Members
  of a group end the intro with `Part of the [<name> group](https://codifycli.com/resources/groups/<id>).`
- **Links between resources are absolute**: `https://codifycli.com/resources/<type>`, and
  `https://codifycli.com/resources/groups/<id>` for groups. Relative links don't work on the website or the dashboard
  (`readme.test.ts` checks this).
- **Don't repeat a stock sentence across READMEs.** "Packages installed outside of Codify are never touched." on twenty
  pages reads as generated. Say it the way it applies to this tool, or leave it out when it's obvious:
  "Formulae you installed with `brew install` by hand stay installed.", "Models you pulled with `ollama pull` stay."
- Write like a person (use the humanizer skill): no em or en dashes (also not ` - ` as a dash in example titles and
  descriptions), no "not X but Y", no filler or marketing words. Plain Markdown only (no MDX components or frontmatter).
- Check every claim against the code.

### Icons

Each resource folder can have an `icon.svg`: the tool's logo, shown on a white tile on the registry pages (main-site
and the dashboard). Resources without one use the closest `icon.svg` in a parent folder (`github-cli-auth` uses
`github-cli/icon.svg`, every `git/` resource the Git logo), else letters. Most come from Simple Icons (CC0, brand
colors): `curl -o icon.svg https://cdn.simpleicons.org/<slug>`. Leave it out when the tool has no logo there (asdf,
VS Code, OpenSSH): letters look better than a lookalike.

`src/resources/icons.ts` finds them and `icons.test.ts` checks that each is a small plain SVG (no scripts, styles,
links or images, under 8 KB). The deploy uploads them to `plugins.codifycli.com/<name>/icons/<hash>.svg` (named by
content, skipped when already there) and stores the URL in `registry_resources.icon_url`.

### Categories, groups and registry metadata

Every resource sets its registry metadata in the `registry` group of `getSettings()`:

```typescript
id: 'nvm',
registry: {
  category: ResourceCategory.LANGUAGES_RUNTIMES,   // from @codifycli/schemas
  keywords: ['node', 'nodejs', 'javascript', 'version-manager'], // lowercase search terms not in the type or description
  homepage: 'https://github.com/nvm-sh/nvm',      // optional: the tool's website
  alternatives: ['fnm', 'asdf'],                   // optional: resource types that do the same job
  defaultConfig,
  exampleConfigs: { example1 },
},
```

Declare an alternative on one side only: the build lists it on both (fnm also shows nvm). Category names are in
`CATEGORY_NAMES` (`src/resources/groups.ts`).

**Groups** are resources that are used together (asdf, asdf-plugin, asdf-install) and get their own page at
`codifycli.com/resources/groups/<id>`. A group is a folder with a `group.json` holding the resources under it:

```json
{
  "id": "asdf",
  "name": "asdf",
  "homepage": "https://asdf-vm.com",
  "description": "What the tool is, for someone who has never used it (same rule as README intros).",
  "howItFits": "What each member does and the order they are set up in.",
  "resources": ["asdf", "asdf-plugin", "asdf-install"]
}
```

`resources` must be exactly the resources in the folder, in setup order. Groups don't nest, so a resource is in at most
one group. `src/resources/groups.test.ts` checks the metadata and the groups.

The build adds the `registry` fields, `group`, `requires`, `primaryParameters`, `suggestParameters` (the parameters with
suggestions from the user's machine: folders, files, versions, `suggest` hooks; the dashboard asks the connected CLI for
them), `import` and `destroy` to
`dist/metadata.json` (the deploy uploads them, the dashboard reads them) and writes
`dist/catalog.json` with the category names and the groups. Each group there also has `needs`: for every member, the
other members it depends on or requires (the diagram on the group page).

## Adding a New Resource

The `create-resource` skill (`.claude/skills/create-resource/SKILL.md`) walks through this in order, and the
`add-examples` skill writes `defaultConfig` and `exampleConfigs`.

1. Create directory: `src/resources/category/resource-name/` (one resource per folder)
2. Define the Zod schema (with a `.describe()` on every field) in the resource file
3. Create resource class extending `Resource<ConfigType>`
4. Implement all required lifecycle methods
5. Register in `src/plugin-resources.ts`
6. Write `README.md` next to it (see Documentation above)
7. Set `registry.category` and `registry.keywords` (and `homepage`, `alternatives` when they apply). If it belongs to a
   group, put it in the group's folder and add it to the `group.json`
8. Create integration test in `test/category/resource-name.test.ts`
9. Run `npm run test:unit` locally, then run the integration test on GitHub on both Linux and macOS (see "Integration
   tests on GitHub" above) and link the passing runs in the PR. A resource isn't released until both pass.

## Important Files

**Core:**
- `/src/plugin-resources.ts` - Resource registration
- `/src/index.ts` - Plugin entry point
- `/codify.json` - Example configuration

**Build:**
- `/scripts/build.ts` - Build process with schema collection
- `/scripts/deploy.ts` - Deployment to Cloudflare R2
- `/scripts/run-completions.ts` - Fetches completions and writes them to the registry (D1, through the Codify API)
- `/rollup.config.js` - Bundling configuration
- `/tsconfig.json` - TypeScript config (ES2024, strict mode)
- `/vitest.config.ts` - Test runner config

**Completions:**
- `/.github/workflows/completions.yml` - Scheduled/manual workflow that runs the completion scripts
- `/scripts/run-completions.ts` - Discovers, fetches and writes completions

**Testing:**
- `/test/setup.ts` - Global test setup/teardown
- `/test/test-utils.ts` - Test helpers

**Example Resources (by complexity):**
- Simple: `src/resources/shell/alias/alias-resource.ts`
- Multi-item: `src/resources/shell/aliases/aliases-resource.ts`
- Complex: `src/resources/git/repository/git-repository.ts`
- Stateful: `src/resources/homebrew/homebrew.ts`
