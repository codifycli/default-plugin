import {
  CreatePlan,
  ExampleConfig,
  getPty,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig, ResourceOs } from '@codifycli/schemas';

import { SnapInstallParameter, SnapPackage } from './install-parameter.js';

export const schema = z.object({
  install: z.array(z.union([z.string(), z.looseObject({
    name: z.string().describe('The snap name.'),
    channel: z.string().optional().describe('The channel to install from, such as stable, edge or 1.28/stable. Defaults to stable.'),
    classic: z.boolean().optional().describe('Install with classic confinement (full system access). Only for snaps that require it.'),
  })])).optional().describe('Snaps to install: a name, or an object with a name, a channel and classic confinement.'),
})
  .describe('Installs snap packages on Linux, and snapd itself if it\'s missing.');

export type SnapConfig = z.infer<typeof schema>;

const defaultConfig: Partial<SnapConfig & ResourceConfig> = {
  install: [],
  os: [ResourceOs.LINUX],
}

const exampleBasic: ExampleConfig = {
  title: 'Install common apps with snap',
  description: 'Install a set of popular applications via snap on an Ubuntu or other snap-enabled Linux system.',
  configs: [{
    type: 'snap',
    install: ['spotify', 'vlc', 'slack'],
    os: ['linux'],
  }]
}

const exampleClassic: ExampleConfig = {
  title: 'Install developer tools with classic snaps',
  description: 'Install developer tools that require classic confinement for full system access.',
  configs: [{
    type: 'snap',
    install: [
      { name: 'code', classic: true },
      { name: 'node', channel: '20/stable', classic: true },
    ],
    os: ['linux'],
  }]
}

export class SnapResource extends Resource<SnapConfig> {

  override getSettings(): ResourceSettings<SnapConfig> {
    return {
      id: 'snap',
      operatingSystems: [OS.Linux],
      schema,
      parameterSettings: {
        install: { stateful: new SnapInstallParameter(), primary: true, destroyItems: true }
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['snapcraft', 'ubuntu', 'linux'],
        homepage: 'https://snapcraft.io',
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleClassic,
        },
      },
    };
  }

  override async refresh(parameters: Partial<SnapConfig>): Promise<Partial<SnapConfig> | null> {
    const $ = getPty();

    const snapCheck = await $.spawnSafe('which snap');
    if (snapCheck.status === SpawnStatus.ERROR) {
      return null;
    }

    return parameters;
  }

  override async create(_plan: CreatePlan<SnapConfig>): Promise<void> {
    if (Utils.isArchBased()) {
      throw new Error('snapd isn\'t in the Arch repositories, only in the AUR, which Codify doesn\'t install from. Install it with an AUR helper (ex: yay -S snapd), run sudo systemctl enable --now snapd.socket, then apply again. pacman has most of what snap offers.');
    }

    await Utils.installViaPkgMgr('snapd');
  }

  override async destroy(): Promise<void> {
    // snap is a core system component and should not be removed
    await Utils.uninstallViaPkgMgr('snapd');
  }
}
