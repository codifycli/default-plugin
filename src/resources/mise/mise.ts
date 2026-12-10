import {
  CreatePlan,
  ExampleConfig,
  FileUtils,
  getPty,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import { constants as fsConstants } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { activationLine, activationShell, binaryCandidates, hasActivation, parsePathOutput, TOOL_SPEC_REGEX } from './mise-utils.js';
import { MiseSettingsParameter } from './settings-parameter.js';
import { MiseToolsParameter } from './tools-parameter.js';

const LOCAL_BIN = path.join(os.homedir(), '.local', 'bin');

const schema = z.object({
  tools: z
    .array(
      z.string()
        .regex(TOOL_SPEC_REGEX, 'Write each tool as tool@version, e.g. node@lts or python@3.12')
        .describe('A tool and its version, written as tool@version (e.g. "node@lts", "python@3.12", "npm:prettier@3").')
    )
    .describe('Tools to install and make your global default, written like `mise use -g` takes them (e.g. ["node@lts", "python@3.12", "go@latest"]). They are saved in ~/.config/mise/config.toml with the version as you wrote it, so "22" means the newest 22.x release. "latest" and "lts" are kept current: each apply installs the newest release when it isn\'t yet. List a tool twice to keep two versions. For tool options, use mise-tool instead, and list each tool in only one place.')
    .optional(),
  settings: z
    .record(
      z.string().describe('Setting name, with dots for nested settings (e.g. "python.uv_venv_auto").'),
      z.union([z.boolean(), z.number(), z.string(), z.array(z.string())]).describe('Setting value.')
    )
    .describe('mise settings to set in ~/.config/mise/config.toml with `mise settings set` (e.g. { "experimental": true, "jobs": 8, "python.uv_venv_auto": true }). mise checks each name and type. Settings you don\'t list are left as they are. All settings: https://mise.jdx.dev/configuration/settings.html')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/mise/README.md' })
  .describe('Installs mise (mise-en-place), the polyglot version manager and asdf replacement for Node.js, Python, Ruby, Go, Java, Terraform and hundreds of other tools, activates it in your shell and sets the global tool versions and mise settings.');

export type MiseConfig = z.infer<typeof schema>;

const defaultConfig: Partial<MiseConfig> = {
  tools: [],
}

const exampleLanguages: ExampleConfig = {
  title: 'Node.js, Python and Go with mise',
  description: 'Install mise and set the current Node.js LTS, Python 3.12 and the latest Go as your global defaults.',
  configs: [{
    type: 'mise',
    tools: ['node@lts', 'python@3.12', 'go@latest'],
  }]
}

const exampleCliTools: ExampleConfig = {
  title: 'Runtimes, command line tools and settings with mise',
  description: 'Use mise for runtimes and for command line tools from its registry and from npm, and let it create a Python virtual environment with uv in each project.',
  configs: [{
    type: 'mise',
    tools: ['node@22', 'python@3.13', 'python@3.12', 'uv@latest', 'jq@latest', 'npm:prettier@3'],
    settings: { 'python.uv_venv_auto': true },
  }]
}

export class MiseResource extends Resource<MiseConfig> {
  getSettings(): ResourceSettings<MiseConfig> {
    return {
      id: 'mise',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        tools: { stateful: new MiseToolsParameter(), order: 2, primary: true, destroyItems: true },
        // Before tools: settings such as python.compile change how tools install
        settings: { stateful: new MiseSettingsParameter(), order: 1 },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['mise-en-place', 'rtx', 'version-manager', 'node', 'python', 'ruby', 'java', 'tool-versions'],
        homepage: 'https://mise.jdx.dev',
        alternatives: ['asdf'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleLanguages,
          example2: exampleCliTools,
        },
      },
    }
  }

  async refresh(): Promise<Partial<MiseConfig> | null> {
    const $ = getPty();

    return (await findMiseBinaries()).length > 0 ? {} : null;
  }

  // The official release binary on both OSes: mise's docs warn that the Homebrew formula's build can be noticeably
  // slower and larger. The installer asks nothing and puts the binary in ~/.local/bin/mise (macOS ships curl, tar and
  // shasum, which is all it needs).
  async create(plan: CreatePlan<MiseConfig>): Promise<void> {
    const $ = getPty();
    if ((await $.spawnSafe('which curl')).status === SpawnStatus.ERROR) {
      await Utils.installViaPkgMgr('curl');
    }

    await $.spawn('curl -fsSL https://mise.run | sh');
    await FileUtils.addPathToShellRc(LOCAL_BIN, true);
    await addActivation();
  }

  async destroy(): Promise<void> {
    const $ = getPty();

    // Codify installs the binary in ~/.local/bin. One elsewhere came from a package manager (Homebrew, apt), which
    // keeps track of it: stop before deleting anything, so the user removes it with that package manager first.
    const binaries = await findMiseBinaries();
    const foreign = binaries.filter((binary) => !binary.startsWith(os.homedir() + path.sep));
    if (foreign.length > 0) {
      throw new Error(`mise at ${foreign.join(', ')} was installed by a package manager, not Codify. Remove it with that package manager (e.g. brew uninstall mise), then run the destroy again.`);
    }

    for (const binary of binaries) {
      await fs.rm(binary, { force: true });
    }

    // Installed tool versions, state and caches. `mise implode` would also delete the shared /usr/local/share/mise.
    for (const dir of miseDataDirs()) {
      await fs.rm(dir, { force: true, recursive: true });
    }

    await FileUtils.removeAllLinesFromShellRc([activationLine('zsh'), activationLine('bash')]);
    Utils.log('Kept your mise config in ~/.config/mise. Delete it by hand if you don\'t want those tool versions back when you reinstall mise.');
  }
}

/**
 * Every mise executable on the user's PATH (from their shell RC), plus ~/.local/bin/mise, where the installer puts it.
 * Doesn't use `which`: after `mise activate`, zsh's `which mise` prints the `mise` shell function.
 */
async function findMiseBinaries(): Promise<string[]> {
  const $ = getPty();
  const { data } = await $.spawnSafe('echo "$PATH"', { interactive: true });

  const candidates = [...new Set([...binaryCandidates('mise', parsePathOutput(data)), path.join(LOCAL_BIN, 'mise')])];
  const found: string[] = [];
  for (const candidate of candidates) {
    if (await isExecutableFile(candidate)) {
      found.push(candidate);
    }
  }

  return found;
}

async function isExecutableFile(file: string): Promise<boolean> {
  try {
    const stat = await fs.stat(file);
    if (!stat.isFile()) {
      return false;
    }

    await fs.access(file, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function addActivation(): Promise<void> {
  for (const rc of Utils.getShellRcFiles()) {
    const contents = await fs.readFile(rc, 'utf8').catch(() => '');
    if (hasActivation(contents)) {
      return;
    }
  }

  const line = activationLine(activationShell(Utils.getShell(), Utils.isMacOS()));
  Utils.log(`Adding ${line} to ${path.basename(Utils.getPrimaryShellRc())} so the tools mise installs are on your PATH.`);
  await FileUtils.addToShellRc(line);
}

function miseDataDirs(): string[] {
  const home = os.homedir();
  const dataHome = process.env.XDG_DATA_HOME || path.join(home, '.local', 'share');
  const stateHome = process.env.XDG_STATE_HOME || path.join(home, '.local', 'state');
  const cacheHome = Utils.isMacOS()
    ? path.join(home, 'Library', 'Caches')
    : process.env.XDG_CACHE_HOME || path.join(home, '.cache');

  return [
    process.env.MISE_DATA_DIR || path.join(dataHome, 'mise'),
    path.join(stateHome, 'mise'),
    process.env.MISE_CACHE_DIR || path.join(cacheHome, 'mise'),
  ];
}
