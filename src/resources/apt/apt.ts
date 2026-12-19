import { CreatePlan, ExampleConfig, Resource, ResourceSettings, SpawnStatus, getPty, z, Utils } from '@codifycli/plugin-core';
import { LinuxDistro, OS, ResourceCategory, ResourceConfig, ResourceOs } from '@codifycli/schemas';

import { AptInstallParameter } from './install-parameter.js';

export const schema = z.object({
  install: z.array(z.string()).optional().describe('Packages to install. Add =version to pin a version (e.g. nodejs=20.*).'),
  update: z.boolean().optional().describe('Run apt-get update before installing. Defaults to true.'),
})
  .describe('Installs packages with apt on Debian, Ubuntu and other Debian-based Linux distributions.');

export type AptConfig = z.infer<typeof schema>;

const defaultConfig: Partial<AptConfig & ResourceConfig> = {
  install: [],
  distro: [LinuxDistro.DEBIAN_BASED],
  os: [ResourceOs.LINUX]
}

const exampleBasic: ExampleConfig = {
  title: 'Install apt packages',
  description: 'Install a set of common development packages using apt on a Debian-based system.',
  configs: [{
    type: 'apt',
    os: [ResourceOs.LINUX],
    distro: [LinuxDistro.DEBIAN_BASED],
    install: ['curl', 'git', 'build-essential'],
  }]
}

const exampleVersionPinned: ExampleConfig = {
  title: 'Install apt packages with pinned versions',
  description: 'Install packages using apt, with specific versions pinned for reproducibility.',
  configs: [{
    type: 'apt',
    distro: [LinuxDistro.DEBIAN_BASED],
    os: [ResourceOs.LINUX],
    install: [
      'curl',
      'nodejs=20.*',
      'python3=3.12.*',
    ],
  }]
}

export class AptResource extends Resource<AptConfig> {

  override getSettings(): ResourceSettings<AptConfig> {
    return {
      id: 'apt',
      operatingSystems: [OS.Linux],
      // By name, not LinuxDistro.DEBIAN_BASED: older CLIs don't match families
      linuxDistros: [LinuxDistro.DEBIAN, LinuxDistro.UBUNTU, LinuxDistro.MINT, LinuxDistro.POP_OS, LinuxDistro.ELEMENTARY_OS, LinuxDistro.KALI],
      schema,
      parameterSettings: {
        install: { stateful: new AptInstallParameter(), primary: true, destroyItems: true },
        update: { type: 'boolean', default: true, setting: true }
      },
      destroy: {
        mode: 'itemsOnly',
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['apt-get', 'debian', 'ubuntu', 'linux'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleVersionPinned,
        },
      },
    };
  }

  override async refresh(parameters: Partial<AptConfig>): Promise<Partial<AptConfig> | null> {
    const $ = getPty();

    const aptCheck = await $.spawnSafe('which apt-get');
    if (aptCheck.status === SpawnStatus.ERROR) {
      return null;
    }

    return parameters;
  }

  override async create(_plan: CreatePlan<AptConfig>): Promise<void> {
    const $ = getPty();

    // Update package lists
    await $.spawn('apt-get update', { requiresRoot: true, interactive: true });
  }

  override async destroy(): Promise<void> {
    // apt is a core system component and should not be removed
    console.warn('apt cannot be destroyed as it is a core system package manager');
  }
}
