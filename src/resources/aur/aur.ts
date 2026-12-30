import { CreatePlan, DestroyPlan, ExampleConfig, ParameterChange, Resource, ResourceSettings, Utils, z } from '@codifycli/plugin-core';
import { LinuxDistro, OS, ResourceCategory, ResourceConfig, ResourceOs } from '@codifycli/schemas';

import { AUR_HELPERS, AurHelper, installHelper, isHelperInstalled, uninstallHelper } from './aur-helper.js';
import { AurInstallParameter } from './install-parameter.js';

export const schema = z.object({
  install: z.array(z.string()).optional().describe('AUR packages to build and install (the names on aur.archlinux.org, e.g. visual-studio-code-bin). Packages ending in -bin repackage the upstream binaries and install much faster than ones built from source.'),
  helper: z.enum(AUR_HELPERS).optional().describe('The AUR helper that builds and installs the packages: yay or paru. Codify installs it from the AUR when it\'s missing. Defaults to yay.'),
})
  .describe('Builds and installs community packages from the Arch User Repository (AUR) with yay or paru, on Arch Linux and Arch-based distributions.');

export type AurConfig = z.infer<typeof schema>;

const defaultConfig: Partial<AurConfig & ResourceConfig> = {
  install: [],
  distro: [LinuxDistro.ARCH_BASED],
  os: [ResourceOs.LINUX],
}

const exampleApps: ExampleConfig = {
  title: 'Install apps that are only in the AUR',
  description: 'Install Microsoft\'s VS Code build, Google Chrome and Spotify, which Arch\'s official repositories don\'t have.',
  configs: [{
    type: 'aur',
    os: [ResourceOs.LINUX],
    distro: [LinuxDistro.ARCH_BASED],
    install: ['visual-studio-code-bin', 'google-chrome', 'spotify'],
  }]
}

const exampleWithPacman: ExampleConfig = {
  title: 'Official packages and AUR packages with paru',
  description: 'Install tools from the official repositories with pacman and the rest from the AUR with paru.',
  configs: [
    {
      type: 'pacman',
      os: [ResourceOs.LINUX],
      distro: [LinuxDistro.ARCH_BASED],
      install: ['git', 'ripgrep', 'fzf'],
    },
    {
      type: 'aur',
      os: [ResourceOs.LINUX],
      distro: [LinuxDistro.ARCH_BASED],
      helper: 'paru',
      install: ['slack-desktop', 'zoom'],
    },
  ]
}

export class AurResource extends Resource<AurConfig> {

  override getSettings(): ResourceSettings<AurConfig> {
    return {
      id: 'aur',
      requires: { linux: ['git'] },
      operatingSystems: [OS.Linux],
      schema,
      dependencies: ['pacman'],
      parameterSettings: {
        install: { stateful: new AurInstallParameter(), primary: true, destroyItems: true },
        // Not a setting: plugin-core leaves settings out of a destroy plan, and destroy has to know which helper to remove
        helper: { type: 'string', default: 'yay', canModify: true },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['arch', 'archlinux', 'arch-user-repository', 'yay', 'paru', 'makepkg', 'pkgbuild', 'manjaro', 'endeavouros'],
        homepage: 'https://aur.archlinux.org',
        defaultConfig,
        exampleConfigs: {
          example1: exampleApps,
          example2: exampleWithPacman,
        },
      },
    };
  }

  override async refresh(parameters: Partial<AurConfig>): Promise<Partial<AurConfig> | null> {
    if (!Utils.isArchBased()) {
      return null;
    }

    return (await isHelperInstalled(parameters.helper ?? 'yay')) ? parameters : null;
  }

  override async create(plan: CreatePlan<AurConfig>): Promise<void> {
    await installHelper(plan.desiredConfig.helper ?? 'yay');
  }

  // refresh only finds the resource when the configured helper is installed, so a new helper is planned as a create.
  // This covers a plan that still changes it: install the new one and keep the old one.
  override async modify(pc: ParameterChange<AurConfig>): Promise<void> {
    if (pc.name === 'helper' && pc.newValue && !(await isHelperInstalled(pc.newValue as AurHelper))) {
      await installHelper(pc.newValue as AurHelper);
    }
  }

  override async destroy(plan: DestroyPlan<AurConfig>): Promise<void> {
    await uninstallHelper(plan.currentConfig.helper ?? 'yay');
  }
}
