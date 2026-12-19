import { CreatePlan, ExampleConfig, getPty, Resource, ResourceSettings, SpawnStatus, z, Utils } from '@codifycli/plugin-core';
import { LinuxDistro, OS, ResourceCategory, ResourceConfig, ResourceOs } from '@codifycli/schemas';

import { YumInstallParameter, YumPackage } from './install-parameter.js';

export const schema = z.object({
  install: z.array(z.union([z.string(), z.looseObject({
    name: z.string().describe('The package name.'),
    version: z.string().optional().describe('The version to install. Omit for the latest version.'),
  })])).optional().describe('Packages to install with yum: a name, or an object with a name and a version (as yum list shows it).'),
  update: z.boolean().optional().describe('Run yum check-update before installing. Defaults to true.'),
})
  .describe('Installs packages with yum on older Red Hat-based Linux (RHEL 7, CentOS 7, Amazon Linux 2).');

export type YumConfig = z.infer<typeof schema>;

const defaultConfig: Partial<YumConfig & ResourceConfig> = {
  install: [],
  distro: [LinuxDistro.RPM_BASED],
  os: [ResourceOs.LINUX]
}

const exampleBasic: ExampleConfig = {
  title: 'Install common dev tools with yum',
  description: 'Install a set of frequently needed development packages on a CentOS/RHEL-based system.',
  configs: [{
    type: 'yum',
    install: ['git', 'curl', 'wget', 'vim', 'make'],
    distro: [LinuxDistro.RPM_BASED],
    os: [ResourceOs.LINUX]
  }]
}

const examplePinned: ExampleConfig = {
  title: 'Install packages at pinned versions',
  description: 'Install specific versions of packages to ensure a reproducible development environment across machines.',
  configs: [{
    type: 'yum',
    install: [
      { name: 'nodejs', version: '20.0.0' },
      { name: 'python3', version: '3.11.0' },
    ],
    distro: [LinuxDistro.RPM_BASED],
    os: [ResourceOs.LINUX]
  }]
}

export class YumResource extends Resource<YumConfig> {

  override getSettings(): ResourceSettings<YumConfig> {
    return {
      id: 'yum',
      operatingSystems: [OS.Linux],
      // By name, not LinuxDistro.RPM_BASED: openSUSE uses zypper, and older CLIs don't match families
      linuxDistros: [LinuxDistro.FEDORA, LinuxDistro.RHEL, LinuxDistro.CENTOS, LinuxDistro.AMAZON_LINUX],
      schema,
      parameterSettings: {
        install: { stateful: new YumInstallParameter(), primary: true, destroyItems: true },
        update: { type: 'boolean', default: true, setting: true }
      },
      destroy: {
        mode: 'itemsOnly',
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['centos', 'rhel', 'linux'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: examplePinned,
        },
      },
    };
  }

  override async refresh(parameters: Partial<YumConfig>): Promise<Partial<YumConfig> | null> {
    const $ = getPty();

    const yumCheck = await $.spawnSafe('which yum');
    if (yumCheck.status === SpawnStatus.ERROR) {
      return null;
    }

    return parameters;
  }

  override async create(_plan: CreatePlan<YumConfig>): Promise<void> {
    const $ = getPty();

    // Update package lists
    await $.spawn('yum check-update', { requiresRoot: true, interactive: true });
  }

  override async destroy(): Promise<void> {
    // yum is a core system component and should not be removed
    throw new Error('yum cannot be destroyed as it is a core system package manager');
  }
}
