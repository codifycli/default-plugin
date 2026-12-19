import { CreatePlan, ExampleConfig, Resource, ResourceSettings, SpawnStatus, getPty, z } from '@codifycli/plugin-core';
import { LinuxDistro, OS, ResourceCategory, ResourceConfig, ResourceOs } from '@codifycli/schemas';

import { PacmanInstallParameter } from './install-parameter.js';

export const schema = z.object({
  install: z.array(z.string()).optional().describe('Packages to install from the official repositories (core, extra, multilib). pacman always installs the version in the repositories, so versions can\'t be pinned. AUR packages are not supported.'),
  update: z.boolean().optional().describe('Upgrade the system with pacman -Syu before installing, which is how Arch expects packages to be installed. Set it to false to install with pacman -S against the package databases already on disk. Defaults to true.'),
})
  .describe('Installs packages with pacman on Arch Linux and Arch-based distributions (Manjaro, EndeavourOS, CachyOS).');

export type PacmanConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PacmanConfig & ResourceConfig> = {
  install: [],
  distro: [LinuxDistro.ARCH_BASED],
  os: [ResourceOs.LINUX],
}

const exampleBasic: ExampleConfig = {
  title: 'Install development packages with pacman',
  description: 'Install a compiler toolchain, git and a few command line tools on an Arch-based system.',
  configs: [{
    type: 'pacman',
    os: [ResourceOs.LINUX],
    distro: [LinuxDistro.ARCH_BASED],
    install: ['base-devel', 'git', 'ripgrep', 'fzf', 'jq'],
  }]
}

const exampleNoUpgrade: ExampleConfig = {
  title: 'Install packages without upgrading the system',
  description: 'Install packages against the package databases already on disk, for machines where you control when the system is upgraded.',
  configs: [{
    type: 'pacman',
    os: [ResourceOs.LINUX],
    distro: [LinuxDistro.ARCH_BASED],
    install: ['htop', 'tmux'],
    update: false,
  }]
}

export class PacmanResource extends Resource<PacmanConfig> {

  override getSettings(): ResourceSettings<PacmanConfig> {
    return {
      id: 'pacman',
      operatingSystems: [OS.Linux],
      schema,
      parameterSettings: {
        install: { stateful: new PacmanInstallParameter(), primary: true, destroyItems: true },
        update: { type: 'boolean', default: true, setting: true },
      },
      destroy: {
        mode: 'itemsOnly',
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['arch', 'archlinux', 'manjaro', 'endeavouros', 'cachyos', 'linux'],
        homepage: 'https://wiki.archlinux.org/title/Pacman',
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleNoUpgrade,
        },
      },
    };
  }

  override async refresh(parameters: Partial<PacmanConfig>): Promise<Partial<PacmanConfig> | null> {
    const $ = getPty();

    const { status } = await $.spawnSafe('which pacman');
    if (status === SpawnStatus.ERROR) {
      return null;
    }

    return parameters;
  }

  override async create(_plan: CreatePlan<PacmanConfig>): Promise<void> {
    throw new Error('pacman is not installed. It is the package manager of Arch Linux and Arch-based distributions: on other distributions use apt, dnf or yum.');
  }

  override async destroy(): Promise<void> {
    // pacman is part of the system and is never removed (destroy.mode is itemsOnly)
  }
}
