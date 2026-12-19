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
import { StarshipPresetParameter, StarshipSettingsParameter } from './config-parameters.js';
import {
  HOOK_REGEX,
  PRESET_NAME_REGEX,
  hasHook,
  hookLine,
  installKind,
  isHookShell,
  linuxReleaseAsset,
  starshipTomlPath,
} from './starship-config.js';

const RELEASE_URL = 'https://github.com/starship/starship/releases/latest/download';
const RELEASE_BINARY = '/usr/local/bin/starship';

export const schema = z.object({
  preset: z.string().regex(PRESET_NAME_REGEX)
    .describe('A ready made look from Starship\'s presets, written to ~/.config/starship.toml with starship preset, e.g. "tokyo-night", "pastel-powerline", "plain-text-symbols". Most presets need a Nerd Font in your terminal (see the nerd-fonts resource); "plain-text-symbols" and "no-nerd-font" work without one. Changing it rewrites starship.toml, and a starship.toml you wrote by hand is copied to starship.toml.bak first.')
    .optional(),
  settings: z.record(z.string(), z.unknown())
    .describe('Keys to set in ~/.config/starship.toml, written as TOML, e.g. { "add_newline": false, "aws": { "disabled": true }, "character": { "success_symbol": "[➜](bold green)" } }. Merged into the file, on top of the preset: keys you don\'t list are kept. See https://starship.rs/config/ for every module and option.')
    .optional(),
  shellHook: z.boolean()
    .describe('Add starship init to the end of your shell startup file (.zshrc or .bashrc). Without it Starship is installed but your prompt doesn\'t change. Defaults to true.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/starship/README.md' })
  .describe('Installs Starship, a fast prompt for zsh and bash that shows the git branch, language versions and how long the last command took, and sets it up with a preset and starship.toml settings.');

export type StarshipConfig = z.infer<typeof schema>;

const defaultConfig: Partial<StarshipConfig> = {
  settings: {},
  shellHook: true,
}

const exampleSettings: ExampleConfig = {
  title: 'A quieter Starship prompt',
  description: 'Install Starship without a blank line before each prompt, a shorter folder path and the cloud modules turned off.',
  configs: [{
    type: 'starship',
    settings: {
      add_newline: false,
      directory: { truncation_length: 2 },
      aws: { disabled: true },
      gcloud: { disabled: true },
    },
  }],
}

const exampleWithFont: ExampleConfig = {
  title: 'Starship with a Nerd Font preset',
  description: 'Install the JetBrains Mono Nerd Font and Starship with the Tokyo Night preset, whose icons need that font.',
  configs: [
    { type: 'nerd-fonts', fonts: ['JetBrainsMono'] },
    { type: 'starship', preset: 'tokyo-night' },
  ],
}

export class StarshipResource extends Resource<StarshipConfig> {
  getSettings(): ResourceSettings<StarshipConfig> {
    return {
      id: 'starship',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // Oh My Zsh sets a theme: Starship's init has to come after it in .zshrc to take over the prompt
      dependencies: ['oh-my-zsh', 'nerd-fonts'],
      parameterSettings: {
        preset: { stateful: new StarshipPresetParameter(), order: 1, primary: true },
        settings: { stateful: new StarshipSettingsParameter(), order: 2 },
        shellHook: { type: 'boolean', canModify: true, default: true },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['prompt', 'zsh', 'bash', 'theme', 'terminal', 'powerline', 'starship-toml'],
        homepage: 'https://starship.rs',
        defaultConfig,
        exampleConfigs: {
          example1: exampleSettings,
          example2: exampleWithFont,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<StarshipConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which starship');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    return { shellHook: await this.isHooked() };
  }

  override async create(plan: CreatePlan<StarshipConfig>): Promise<void> {
    await (Utils.isMacOS() || Utils.isArchBased() ? Utils.installViaPkgMgr('starship') : this.installRelease());

    if (plan.desiredConfig.shellHook !== false) {
      await this.addHook();
    }
  }

  override async modify(pc: ParameterChange<StarshipConfig>, _plan: ModifyPlan<StarshipConfig>): Promise<void> {
    if (pc.name === 'shellHook') {
      await (pc.newValue === false ? this.removeHook() : this.addHook());
    }
  }

  override async destroy(_plan: DestroyPlan<StarshipConfig>): Promise<void> {
    const $ = getPty();
    await this.removeHook();

    const { status, data } = await $.spawnSafe('command -v starship', { interactive: true });
    const binary = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
    const realPath = binary ? await fs.realpath(binary).catch(() => binary) : '';

    switch (installKind(realPath, Utils.isArchBased())) {
      case 'homebrew':
      case 'pacman': {
        await Utils.uninstallViaPkgMgr('starship');
        break;
      }

      case 'release': {
        await $.spawn(`rm -f ${RELEASE_BINARY}`, { requiresRoot: true });
        break;
      }

      default: {
        if (realPath) {
          Utils.log(`Leaving ${realPath}: Starship was installed there by something other than Codify. Remove it the way you installed it.`);
        }
      }
    }

    const tomlPath = starshipTomlPath();
    if (await FileUtils.fileExists(tomlPath)) {
      Utils.log(`Keeping ${tomlPath}, in case you install Starship again.`);
    }
  }

  /** The static musl build from GitHub, into /usr/local/bin (what Starship's install script does, without needing curl) */
  private async installRelease(): Promise<void> {
    const $ = getPty();
    if ((await $.spawnSafe('which tar')).status !== SpawnStatus.SUCCESS) {
      await Utils.installViaPkgMgr('tar');
    }

    const asset = linuxReleaseAsset();
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-starship-'));
    try {
      const archive = path.join(temporaryDir, asset);
      await downloadFile(`${RELEASE_URL}/${asset}`, archive);
      await $.spawn(`tar -xzf ${shellArg(archive)} -C ${shellArg(temporaryDir)}`);
      await $.spawn(`install -m 755 ${shellArg(path.join(temporaryDir, 'starship'))} ${RELEASE_BINARY}`, { requiresRoot: true });
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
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
      throw new Error(`Codify can add Starship to zsh and bash, but your shell is ${shell ?? 'unknown'}. See https://starship.rs/guide/#step-2-set-up-your-shell-to-use-starship to add it by hand, and set shellHook to false.`);
    }

    // At the end of the file, after anything else that sets the prompt (Oh My Zsh themes, PS1)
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
