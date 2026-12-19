import { CreatePlan, ExampleConfig, getPty, Resource, ResourceSettings, SpawnStatus, z, Utils } from '@codifycli/plugin-core';
import { LinuxDistro, OS, ResourceCategory, ResourceConfig, ResourceOs } from '@codifycli/schemas';

import { DnfInstallParameter, DnfPackage } from './install-parameter.js';

export const schema = z.object({
  install: z.array(z.union([z.string(), z.looseObject({
    name: z.string().describe('The package name.'),
    version: z.string().optional().describe('The version to install. Omit for the latest version.'),
  })])).optional().describe('Packages to install with dnf: a name, or an object with a name and a version (as dnf list shows it).'),
  update: z.boolean().optional().describe('Run dnf check-update before installing. Defaults to true.'),
})
  .describe('Installs packages with dnf on Fedora and modern Red Hat-based Linux (RHEL, Rocky, AlmaLinux).');

export type DnfConfig = z.infer<typeof schema>;

const defaultConfig: Partial<DnfConfig & ResourceConfig> = {
  install: [],
  distro: [LinuxDistro.RPM_BASED],
  os: [ResourceOs.LINUX]
}

const exampleBasic: ExampleConfig = {
  title: 'Install common dev tools with dnf',
  description: 'Install a set of frequently needed development packages on a Fedora/RHEL-based system.',
  configs: [{
    type: 'dnf',
    install: ['git', 'curl', 'wget', 'vim', 'make'],
    distro: ['rpm-based'],
    os: ['linux'],
  }]
}

const examplePinned: ExampleConfig = {
  title: 'Install packages at pinned versions',
  description: 'Install specific versions of packages to ensure a reproducible development environment across machines.',
  configs: [{
    type: 'dnf',
    install: [
      { name: 'nodejs', version: '20.0.0' },
      { name: 'python3', version: '3.11.0' },
    ],
    distro: ['rpm-based'],
    os: ['linux'],
  }]
}

export class DnfResource extends Resource<DnfConfig> {

  override getSettings(): ResourceSettings<DnfConfig> {
    return {
      id: 'dnf',
      operatingSystems: [OS.Linux],
      // By name, not LinuxDistro.RPM_BASED: openSUSE uses zypper, and older CLIs don't match families
      linuxDistros: [LinuxDistro.FEDORA, LinuxDistro.RHEL, LinuxDistro.CENTOS, LinuxDistro.AMAZON_LINUX],
      schema,
      parameterSettings: {
        install: { stateful: new DnfInstallParameter(), primary: true, destroyItems: true },
        update: { type: 'boolean', default: true, setting: true }
      },
      destroy: {
        mode: 'itemsOnly',
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['fedora', 'rhel', 'linux'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: examplePinned,
        },
      },
    };
  }

  override async refresh(parameters: Partial<DnfConfig>): Promise<Partial<DnfConfig> | null> {
    const $ = getPty();

    const dnfCheck = await $.spawnSafe('which dnf');
    if (dnfCheck.status === SpawnStatus.ERROR) {
      return null;
    }

    return parameters;
  }

  override async create(_plan: CreatePlan<DnfConfig>): Promise<void> {
    const $ = getPty();

    // Update package lists
    await $.spawnSafe('dnf check-update', { requiresRoot: true, interactive: true });
  }

  override async destroy(): Promise<void> {
    // dnf is a core system component and should not be removed
    throw new Error('dnf cannot be destroyed as it is a core system package manager');
  }
}
