import {
  CreatePlan,
  ExampleConfig,
  FileUtils,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { nanoid } from 'nanoid';

import { shellArg, assertSafeUnquotedPath } from '../../utils/shell-escape.js';
import { untildify } from '../../utils/untildify.js';
import { CasksParameter } from './casks-parameter.js'
import { FormulaeParameter } from './formulae-parameter.js';
import { TapsParameter } from './tap-parameter.js';
import { requiresOnLinux, requiresOnMacOS } from '../../utils/requires.js';
import { downloadFile, runInstallScript } from '../../utils/download.js';

export const schema = z.object({
  formulae: z.array(z.string()).optional().describe('Formulae (command line tools) to install (e.g. ["jq", "ripgrep"]).'),
  casks: z.array(z.string()).optional().describe('Casks (apps) to install (e.g. ["google-chrome", "slack"]).'),
  taps: z.array(z.string()).optional().describe('Taps (third-party repositories of formulae and casks) to add (e.g. ["hashicorp/tap"]).'),
  directory: z.string().optional().describe('Directory to install Homebrew into. Defaults to the standard prefix: /opt/homebrew on Apple silicon, /usr/local on Intel Macs, /home/linuxbrew/.linuxbrew on Linux.'),
  skipAlreadyInstalledCasks: z.boolean().optional().describe('Skip casks whose app is already installed outside Homebrew (for example dragged into /Applications) instead of failing. Defaults to true.'),
  onlyPlanUserInstalled: z.boolean().optional().describe('Ignore formulae that Homebrew installed as dependencies, so only packages you asked for show up in the plan and in imports. Defaults to true.'),
})
  .describe('Installs Homebrew, the package manager for macOS and Linux, and the formulae (command line tools), casks (apps) and taps you list.');

export type HomebrewConfig = z.infer<typeof schema>;

const defaultConfig: Partial<HomebrewConfig> = {
  formulae: [],
  casks: [],
}

const exampleFormulae: ExampleConfig = {
  title: 'Install common CLI tools',
  description: 'Install Homebrew and a set of essential command-line utilities for development.',
  configs: [{
    type: 'homebrew',
    formulae: ['git', 'wget', 'jq', 'ripgrep', 'tree', 'htop'],
    casks: [],
  }]
}

const exampleWithCasks: ExampleConfig = {
  title: 'Install CLI tools and GUI apps',
  description: 'Install Homebrew with developer CLI tools and popular GUI applications via casks.',
  configs: [{
    type: 'homebrew',
    formulae: ['git', 'wget', 'jq', 'ripgrep'],
    casks: ['visual-studio-code', 'iterm2', 'google-chrome'],
  }]
}

export class HomebrewResource extends Resource<HomebrewConfig> {

  override getSettings(): ResourceSettings<HomebrewConfig> {
    return {
      schema,
      operatingSystems: [OS.Darwin, OS.Linux],
      id: 'homebrew',
      requires: [...requiresOnMacOS('xcode-tools'), ...requiresOnLinux('curl')],
      parameterSettings: {
        taps: { stateful: new TapsParameter(), order: 1 },
        formulae: { stateful: new FormulaeParameter(), order: 2, primary: true, destroyItems: true },
        casks: { stateful: new CasksParameter(), order: 3, primary: true, destroyItems: true },
        directory: { type: 'directory' },
        skipAlreadyInstalledCasks: { type: 'boolean', default: true, setting: true },
        onlyPlanUserInstalled: { type: 'boolean', default: true, setting: true },
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['brew', 'formulae', 'casks', 'macos'],
        homepage: 'https://brew.sh',
        alternatives: ['macports'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleFormulae,
          example2: exampleWithCasks,
        },
      },
    };
  }

  override async refresh(parameters: Partial<HomebrewConfig>): Promise<Partial<HomebrewConfig> | null> {
    const $ = getPty();

    const homebrewInfo = await $.spawnSafe('brew config', { env: { HOMEBREW_NO_ASK: 1, NONINTERACTIVE: 1 }});
    if (homebrewInfo.status === SpawnStatus.ERROR) {
      return null;
    }

    const result: Partial<HomebrewConfig> = {}
    if (parameters.directory) {
      result.directory = this.getCurrentLocation(homebrewInfo.data);
    }

    return result;
  }

  override async create(plan: CreatePlan<HomebrewConfig>): Promise<void> {

    if (plan.desiredConfig.directory) {
      return this.installBrewInCustomDir(plan.desiredConfig.directory)
    }


    await runInstallScript('https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh', {
      shell: '/bin/bash',
        requiresSudoAskpass: true,
        env: {
          NONINTERACTIVE: 1,
        },
      }
    );

    const brewPath = Utils.isLinux() ? '/home/linuxbrew/.linuxbrew/bin/brew' : '/opt/homebrew/bin/brew';
    await FileUtils.addToShellRc(`eval "$(${brewPath} shellenv)"`);

    // TODO: Add a check here to see if homebrew is writable
    //  Either add a warning or a parameter to edit the permissions on /opt/homebrew
  }

  override async destroy(): Promise<void> {
    const $ = getPty();

    const { status } = await $.spawnSafe('which brew', { interactive: true });
    if (status === SpawnStatus.ERROR) {
      return;
    }

    const homebrewInfo = await $.spawn('brew config', { interactive: true, env: { NONINTERACTIVE: 1 } });
    const homebrewDirectory = this.getCurrentLocation(homebrewInfo.data)

    if (homebrewDirectory === '/opt/homebrew') {
      await $.spawnSafe(
        '/bin/bash -c "$(/usr/bin/curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/uninstall.sh)"',
        {
          requiresSudoAskpass: true,
          env: {
            NONINTERACTIVE: 1,
          },
        })
    } else {
      await $.spawn(`rm -rf ${shellArg(homebrewDirectory)}`, { requiresRoot: true });
    }

    // Delete eval from .zshrc
    await FileUtils.removeLineFromShellRc(`eval "$(${homebrewDirectory}/bin/brew shellenv)"`)
  }

  private async installBrewInCustomDir(dir: string): Promise<void> {
    const $ = getPty();
    const absoluteDir = path.resolve(untildify(dir))

    try {
      await fs.access(absoluteDir)
    } catch {
      await fs.mkdir(absoluteDir, { recursive: true });
    }

    // Un-tar brew in a custom dir: https://github.com/Homebrew/brew/blob/664d0c67d5947605c914c4c56ebcfaa80cb6eca0/docs/Installation.md#untar-anywhere
    // the location where brew is first activated is where it will be installed
    const tarball = path.join(absoluteDir, 'brew.tar.gz');
    await downloadFile('https://github.com/Homebrew/brew/tarball/master', tarball);
    await $.spawn('tar xzf brew.tar.gz --strip 1', { cwd: absoluteDir });
    await fs.rm(tarball, { force: true });

    // Activate brew to install it in the directory
    await $.spawn(
      './brew config', {
        cwd: path.join(absoluteDir, '/bin'),
        interactive: true
      })

    // Update shell startup scripts. The directory sits unquoted inside $(...) in the startup file.
    assertSafeUnquotedPath(absoluteDir, 'Homebrew directory');
    await FileUtils.addToShellRc(`eval "$(${absoluteDir}/bin/brew shellenv)"`);
  }

  // Ex:
  // HOMEBREW_VERSION: 4.2.9-114-ge9cb65b
  // ORIGIN: https://github.com/Homebrew/brew
  private getCurrentLocation(homebrewInfo: string) {
    const homebrewPrefix = homebrewInfo.split('\n')
      .find((x) => x.includes('HOMEBREW_PREFIX'))
    if (!homebrewPrefix) {
      throw new Error(`Homebrew prefix not found in config \n${homebrewInfo}`)
    }

    return homebrewPrefix.split(':')[1].trim()
  }
}
