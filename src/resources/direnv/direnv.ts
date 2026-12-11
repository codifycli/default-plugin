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
import path from 'node:path';

import { FileUtils } from '../../utils/file-utils.js';
import { requiresOnMacOS } from '../../utils/requires.js';
import {
  DirenvSettingsChange,
  HOOK_REGEX,
  direnvTomlPath,
  hasHook,
  hookLine,
  isHookShell,
  readDirenvSettings,
  updateDirenvToml,
} from './direnv-config.js';

export const schema = z.object({
  loadDotenv: z.boolean().optional()
    .describe('Load .env files as well as .envrc, so a project with only a .env file works without an .envrc (load_dotenv in direnv.toml).'),
  trustedDirectories: z.array(z.string()).optional()
    .describe('Folders whose .envrc and .env files load without running direnv allow first, e.g. ["~/code"]. Only list folders that hold your own code: a repository cloned there can run commands in your shell as soon as you cd into it.'),
  shellHook: z.boolean().optional()
    .describe('Add direnv\'s hook to your shell startup file (.zshrc or .bashrc). Without it direnv is installed but never loads anything. Defaults to true.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/direnv/README.md' })
  .describe('Installs direnv, which loads a project\'s environment variables from .envrc or .env when you cd into its folder and unloads them when you leave, and hooks it into zsh or bash.');

export type DirenvConfig = z.infer<typeof schema>;

const defaultConfig: Partial<DirenvConfig> = {
  loadDotenv: true,
  trustedDirectories: [],
  shellHook: true,
}

const exampleTrusted: ExampleConfig = {
  title: 'Project variables without direnv allow',
  description: 'Load .env and .envrc files automatically in your own projects folder, while projects anywhere else still ask for direnv allow.',
  configs: [{
    type: 'direnv',
    loadDotenv: true,
    trustedDirectories: ['~/projects'],
  }]
}

const exampleWithNode: ExampleConfig = {
  title: 'Per project Node.js and variables',
  description: 'Install Node.js with nvm and direnv, so each project can set its own variables and PATH in an .envrc.',
  configs: [
    { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
    { type: 'direnv', loadDotenv: true, trustedDirectories: ['~/code'] },
  ]
}

export class DirenvResource extends Resource<DirenvConfig> {
  getSettings(): ResourceSettings<DirenvConfig> {
    return {
      id: 'direnv',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: [...Utils.isMacOS() ? ['homebrew'] : []],
      parameterSettings: {
        loadDotenv: { type: 'boolean', canModify: true, primary: true },
        trustedDirectories: { canModify: true, itemType: 'directory', primary: true },
        shellHook: { type: 'boolean', canModify: true, default: true },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['envrc', 'dotenv', 'env', 'environment-variables', 'zsh', 'bash'],
        homepage: 'https://direnv.net',
        defaultConfig,
        exampleConfigs: {
          example1: exampleTrusted,
          example2: exampleWithNode,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<DirenvConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which direnv');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    const settings = readDirenvSettings(await this.readToml());
    return {
      loadDotenv: settings.loadDotenv,
      trustedDirectories: settings.trustedDirectories,
      shellHook: await this.isHooked(),
    };
  }

  override async create(plan: CreatePlan<DirenvConfig>): Promise<void> {
    const config = plan.desiredConfig;
    await Utils.installViaPkgMgr('direnv');

    if (config.shellHook !== false) {
      await this.addHook();
    }

    await this.updateToml({
      loadDotenv: config.loadDotenv,
      addTrusted: config.trustedDirectories,
    });
  }

  override async modify(pc: ParameterChange<DirenvConfig>, _plan: ModifyPlan<DirenvConfig>): Promise<void> {
    switch (pc.name) {
      case 'shellHook': {
        await (pc.newValue === false ? this.removeHook() : this.addHook());
        break;
      }

      case 'loadDotenv': {
        await this.updateToml({ loadDotenv: Boolean(pc.newValue) });
        break;
      }

      case 'trustedDirectories': {
        const next = (pc.newValue ?? []) as string[];
        const previous = (pc.previousValue ?? []) as string[];
        await this.updateToml({
          addTrusted: next,
          removeTrusted: previous.filter((p) => !next.includes(p)),
        });
        break;
      }
    }
  }

  override async destroy(_plan: DestroyPlan<DirenvConfig>): Promise<void> {
    await this.removeHook();
    await Utils.uninstallViaPkgMgr('direnv');

    const tomlPath = direnvTomlPath();
    if (await FileUtils.fileExists(tomlPath)) {
      Utils.log(`Keeping ${tomlPath} and the folders you allowed with direnv allow, in case you install direnv again.`);
    }
  }

  private async readToml(): Promise<string> {
    const tomlPath = direnvTomlPath();
    return (await FileUtils.fileExists(tomlPath)) ? fs.readFile(tomlPath, 'utf8') : '';
  }

  private async updateToml(change: DirenvSettingsChange): Promise<void> {
    if (change.loadDotenv === undefined && !change.addTrusted?.length && !change.removeTrusted?.length) {
      return;
    }

    const tomlPath = direnvTomlPath();
    const contents = await this.readToml();
    const updated = updateDirenvToml(contents, change);
    if (updated === contents) {
      return;
    }

    Utils.log(`Updating ${tomlPath}`);
    await fs.mkdir(path.dirname(tomlPath), { recursive: true });
    await fs.writeFile(tomlPath, updated, 'utf8');
  }

  private async isHooked(): Promise<boolean> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasHook(await fs.readFile(file, 'utf8'))) {
        return true;
      }
    }

    return false;
  }

  private async addHook(): Promise<void> {
    if (await this.isHooked()) {
      return;
    }

    const shell = Utils.getShell();
    if (!isHookShell(shell)) {
      throw new Error(`Codify can add direnv's hook to zsh and bash, but your shell is ${shell ?? 'unknown'}. See https://direnv.net/docs/hook.html to hook it into your shell by hand, and set shellHook to false.`);
    }

    // The hook goes at the end of the file, after anything else that changes the prompt (direnv's docs ask for this)
    await FileUtils.addToStartupFile(hookLine(shell));
  }

  private async removeHook(): Promise<void> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasHook(await fs.readFile(file, 'utf8'))) {
        await FileUtils.removeLineFromFile(file, HOOK_REGEX);
      }
    }
  }
}
