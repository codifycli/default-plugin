import { ExampleConfig, Resource, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceOs } from '@codifycli/schemas';

import { FEATURE_NAME_REGEX } from './features-utils.js';
import { WindowsFeaturesParameter } from './features-parameter.js';

export const schema = z.object({
  features: z.array(z.string().regex(FEATURE_NAME_REGEX).describe('A feature name, e.g. VirtualMachinePlatform.')).optional()
    .describe('Optional features to turn on, by their name (Get-WindowsOptionalFeature -Online lists them), e.g. ["Microsoft-Windows-Subsystem-Linux", "VirtualMachinePlatform", "Microsoft-Hyper-V-All", "Containers"].'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/windows-features/README.md' })
  .describe('Turns on Windows optional features (Turn Windows features on or off) such as Hyper-V, Virtual Machine Platform, Windows Subsystem for Linux, Containers or .NET Framework 3.5, and asks for a restart when Windows needs one.');

export type WindowsFeaturesConfig = z.infer<typeof schema>;

const defaultConfig: Partial<WindowsFeaturesConfig> = {
  features: [],
};

const exampleVirtualization: ExampleConfig = {
  title: 'Virtualization for WSL 2 and Docker',
  description: 'Turn on the Virtual Machine Platform and Windows Subsystem for Linux features that WSL 2 and Docker Desktop run on.',
  configs: [{
    type: 'windows-features',
    os: [ResourceOs.WINDOWS],
    features: ['Microsoft-Windows-Subsystem-Linux', 'VirtualMachinePlatform'],
  }],
};

const exampleHyperV: ExampleConfig = {
  title: 'Hyper-V and Windows containers',
  description: 'Turn on Hyper-V with its management tools and the Containers feature for Windows containers (Pro, Enterprise and Education editions).',
  configs: [{
    type: 'windows-features',
    os: [ResourceOs.WINDOWS],
    features: ['Microsoft-Hyper-V-All', 'Containers'],
  }],
};

export class WindowsFeaturesResource extends Resource<WindowsFeaturesConfig> {
  getSettings(): ResourceSettings<WindowsFeaturesConfig> {
    return {
      id: 'windows-features',
      operatingSystems: [OS.Windows],
      schema,
      parameterSettings: {
        features: { stateful: new WindowsFeaturesParameter(), primary: true, destroyItems: true },
      },
      // Windows itself can't be removed: destroying turns off the declared features instead
      destroy: {
        mode: 'itemsOnly',
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.SYSTEM_DESKTOP,
        keywords: ['optional-features', 'hyper-v', 'virtualization', 'dism', 'containers', 'wsl'],
        homepage: 'https://learn.microsoft.com/powershell/module/dism/enable-windowsoptionalfeature',
        defaultConfig,
        exampleConfigs: {
          example1: exampleVirtualization,
          example2: exampleHyperV,
        },
      },
    };
  }

  /** Optional features are part of Windows: the resource always exists */
  override async refresh(parameters: Partial<WindowsFeaturesConfig>): Promise<Partial<WindowsFeaturesConfig> | null> {
    return parameters;
  }

  override async create(): Promise<void> {}

  override async destroy(): Promise<void> {}
}
