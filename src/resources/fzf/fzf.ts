import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import {
  ENV_SETTINGS,
  ENV_VARIABLES,
  EnvSetting,
  HOOK_REGEX,
  MIN_HOOK_VERSION,
  envLine,
  envRegex,
  hasHook,
  hasOwnHook,
  hookLine,
  installKind,
  isAtLeast,
  isHookShell,
  linuxReleaseAsset,
  parseFzfVersion,
  readEnvValue,
  versionFromReleaseUrl,
} from './fzf-utils.js';

const RELEASES_URL = 'https://github.com/junegunn/fzf/releases';
const RELEASE_BINARY = '/usr/local/bin/fzf';

export const schema = z.object({
  shellHook: z.boolean().optional()
    .describe('Add fzf\'s key bindings to your shell startup file (.zshrc or .bashrc): Ctrl-R searches your command history, Ctrl-T pastes a file path, Alt-C (Option-C on a Mac) jumps into a folder and **<Tab> completes paths. Defaults to true.'),
  defaultCommand: z.string().optional()
    .describe('The command plain fzf lists files with (FZF_DEFAULT_COMMAND), e.g. "fd --type f --hidden --exclude .git" to skip what .gitignore ignores. Leave it out to use fzf\'s own file walker.'),
  defaultOptions: z.string().optional()
    .describe('Options for every fzf window (FZF_DEFAULT_OPTS), e.g. "--height 40% --layout reverse --border". See man fzf for the list.'),
  ctrlTCommand: z.string().optional()
    .describe('The command Ctrl-T lists files with (FZF_CTRL_T_COMMAND), e.g. "fd --type f --hidden --exclude .git". Ctrl-T doesn\'t use defaultCommand, so set both to change both.'),
  ctrlTOptions: z.string().optional()
    .describe('Options for the Ctrl-T window only (FZF_CTRL_T_OPTS), e.g. "--preview \'bat --color=always {}\'" to show the file next to the list.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/fzf/README.md' })
  .describe('Installs fzf, the fuzzy finder for the terminal, with its key bindings for zsh and bash: Ctrl-R to search your command history, Ctrl-T to find a file and Alt-C to jump into a folder.');

export type FzfConfig = z.infer<typeof schema>;

const defaultConfig: Partial<FzfConfig> = {
  shellHook: true,
  defaultOptions: '--height 40% --layout reverse --border',
}

const exampleLayout: ExampleConfig = {
  title: 'fzf with a compact layout',
  description: 'Install fzf with its key bindings and open its search under the prompt instead of full screen, newest matches at the top.',
  configs: [{
    type: 'fzf',
    shellHook: true,
    defaultOptions: '--height 40% --layout reverse --border',
  }],
}

const exampleWithFd: ExampleConfig = {
  title: 'fzf with fd and file previews',
  description: 'Install fd and bat with Homebrew, then fzf set to list files with fd (skipping what .gitignore ignores) and preview them with bat on Ctrl-T.',
  configs: [
    { type: 'homebrew', formulae: ['fd', 'bat'], os: ['macOS'] },
    {
      type: 'fzf',
      defaultCommand: 'fd --type f --hidden --exclude .git',
      ctrlTCommand: 'fd --type f --hidden --exclude .git',
      ctrlTOptions: '--preview \'bat --color=always --style=numbers --line-range=:300 {}\'',
      os: ['macOS'],
    },
  ],
}

export class FzfResource extends Resource<FzfConfig> {
  getSettings(): ResourceSettings<FzfConfig> {
    return {
      id: 'fzf',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // Oh My Zsh and zsh-vi-mode bind keys too: fzf's bindings have to be loaded after them to win
      dependencies: ['oh-my-zsh'],
      parameterSettings: {
        shellHook: { type: 'boolean', canModify: true, default: true },
        defaultCommand: { type: 'string', canModify: true },
        defaultOptions: { type: 'string', canModify: true, primary: true },
        ctrlTCommand: { type: 'string', canModify: true },
        ctrlTOptions: { type: 'string', canModify: true },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['fuzzy-finder', 'history-search', 'ctrl-r', 'zsh', 'bash', 'key-bindings', 'terminal', 'search'],
        homepage: 'https://junegunn.github.io/fzf/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleLayout,
          example2: exampleWithFd,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<FzfConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which fzf');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    const contents = await readShellRcFiles();
    const result: Partial<FzfConfig> = { shellHook: hasHook(contents) };
    for (const setting of ENV_SETTINGS) {
      const value = readEnvValue(contents, ENV_VARIABLES[setting]);
      if (value !== undefined) {
        result[setting] = value;
      }
    }

    return result;
  }

  override async create(plan: CreatePlan<FzfConfig>): Promise<void> {
    const config = plan.desiredConfig;
    await (Utils.isMacOS() || Utils.isArchBased() ? Utils.installViaPkgMgr('fzf') : this.installRelease());

    for (const setting of ENV_SETTINGS) {
      if (config[setting] !== undefined) {
        await setEnv(setting, config[setting]);
      }
    }

    if (config.shellHook !== false) {
      await this.addHook();
    }
  }

  override async modify(pc: ParameterChange<FzfConfig>, _plan: ModifyPlan<FzfConfig>): Promise<void> {
    if (pc.name === 'shellHook') {
      await (pc.newValue === false ? this.removeHook() : this.addHook());
      return;
    }

    if ((ENV_SETTINGS as string[]).includes(pc.name)) {
      await setEnv(pc.name as EnvSetting, pc.newValue as string | undefined);
    }
  }

  override async destroy(_plan: DestroyPlan<FzfConfig>): Promise<void> {
    const $ = getPty();
    await this.removeHook();
    for (const setting of ENV_SETTINGS) {
      await setEnv(setting, undefined);
    }

    const { status, data } = await $.spawnSafe('command -v fzf', { interactive: true });
    const binary = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
    const realPath = binary ? await fs.realpath(binary).catch(() => binary) : '';

    switch (installKind(realPath, Utils.isArchBased())) {
      case 'homebrew':
      case 'pacman': {
        await Utils.uninstallViaPkgMgr('fzf');
        break;
      }

      case 'release': {
        await $.spawn(`rm -f ${RELEASE_BINARY}`, { requiresRoot: true });
        break;
      }

      default: {
        if (realPath) {
          Utils.log(`Leaving ${realPath}: fzf was installed there by something other than Codify. Remove it the way you installed it.`);
        }
      }
    }
  }

  /**
   * The newest release from GitHub, into /usr/local/bin. Debian and Ubuntu package an fzf too old for `fzf --zsh`
   * (Ubuntu 24.04 ships 0.44), so their package isn't used.
   */
  private async installRelease(): Promise<void> {
    const $ = getPty();
    if ((await $.spawnSafe('which tar')).status !== SpawnStatus.SUCCESS) {
      await Utils.installViaPkgMgr('tar');
    }

    const latest = await fetch(`${RELEASES_URL}/latest`, { method: 'HEAD', redirect: 'follow' });
    const version = versionFromReleaseUrl(latest.url);
    if (!version) {
      throw new Error(`Unable to find the newest fzf release (${RELEASES_URL}/latest answered ${latest.status} from ${latest.url})`);
    }

    const asset = linuxReleaseAsset(version);
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-fzf-'));
    try {
      const archive = path.join(temporaryDir, asset);
      await downloadFile(`${RELEASES_URL}/download/v${version}/${asset}`, archive);
      await $.spawn(`tar -xzf ${shellArg(archive)} -C ${shellArg(temporaryDir)}`);
      await $.spawn(`install -m 755 ${shellArg(path.join(temporaryDir, 'fzf'))} ${RELEASE_BINARY}`, { requiresRoot: true });
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }

  private async addHook(): Promise<void> {
    if (hasHook(await readShellRcFiles())) {
      return;
    }

    const shell = Utils.getShell();
    if (!isHookShell(shell)) {
      throw new Error(`Codify can add fzf's key bindings to zsh and bash, but your shell is ${shell ?? 'unknown'}. See https://github.com/junegunn/fzf#setting-up-shell-integration to add them by hand, and set shellHook to false.`);
    }

    const $ = getPty();
    const { data } = await $.spawnSafe('fzf --version', { interactive: true });
    const version = parseFzfVersion(data);
    if (version && !isAtLeast(version, MIN_HOOK_VERSION)) {
      throw new Error(`The fzf on your PATH is version ${version.join('.')}, too old for its key bindings line (fzf --${shell === 'zsh' ? 'zsh' : 'bash'} needs ${MIN_HOOK_VERSION}). It probably came from your distribution's package manager: uninstall it (for example sudo apt remove fzf) and apply again, and Codify installs the current release.`);
    }

    await FileUtils.addToStartupFile(hookLine(shell));
  }

  private async removeHook(): Promise<void> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasOwnHook(await fs.readFile(file, 'utf8'))) {
        await FileUtils.removeLineFromFile(file, HOOK_REGEX);
      }
    }
  }
}

async function readShellRcFiles(): Promise<string> {
  const contents: string[] = [];
  for (const file of Utils.getShellRcFiles()) {
    if (await FileUtils.fileExists(file)) {
      contents.push(await fs.readFile(file, 'utf8'));
    }
  }

  return contents.join('\n');
}

/** Replaces the export line of a setting in the shell startup files, or removes it when value is undefined */
async function setEnv(setting: EnvSetting, value: string | undefined): Promise<void> {
  const variable = ENV_VARIABLES[setting];
  const regex = envRegex(variable);
  for (const file of Utils.getShellRcFiles()) {
    if ((await FileUtils.fileExists(file)) && regex.test(await fs.readFile(file, 'utf8'))) {
      Utils.log(`Removing ${variable} from ${file}`);
      await FileUtils.removeLineFromFile(file, regex);
    }
  }

  if (value !== undefined) {
    await FileUtils.addToStartupFile(envLine(variable, value));
  }
}
