import { ExampleConfig, Resource, ResourceSettings, SpawnStatus, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceOs } from '@codifycli/schemas';

import { WingetPackagesParameter } from './packages-parameter.js';
import { WINGET_ID_REGEX } from './winget-utils.js';

export const schema = z.object({
  packages: z.array(z.string().regex(WINGET_ID_REGEX).describe('A winget package id, e.g. Git.Git.')).optional()
    .describe('Packages to install, by their winget id (winget search <name> shows it), e.g. ["Git.Git", "Microsoft.VisualStudioCode", "Python.Python.3.12"].'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/winget/README.md' })
  .describe('Installs Windows apps and tools with winget, the Windows Package Manager that comes with Windows 10 and 11.');

export type WingetConfig = z.infer<typeof schema>;

const defaultConfig: Partial<WingetConfig> = {
  packages: [],
};

const exampleDevTools: ExampleConfig = {
  title: 'Developer tools on Windows',
  description: 'Install Git, VS Code, Windows Terminal and PowerShell 7 with winget.',
  configs: [{
    type: 'winget',
    os: [ResourceOs.WINDOWS],
    packages: ['Git.Git', 'Microsoft.VisualStudioCode', 'Microsoft.WindowsTerminal', 'Microsoft.PowerShell'],
  }],
};

const exampleWithWsl: ExampleConfig = {
  title: 'Windows apps and Ubuntu on WSL',
  description: 'Install everyday apps on Windows with winget and Ubuntu on WSL for Linux development.',
  configs: [
    {
      type: 'winget',
      os: [ResourceOs.WINDOWS],
      packages: ['Mozilla.Firefox', 'Docker.DockerDesktop', 'Microsoft.VisualStudioCode'],
    },
    {
      type: 'wsl',
      os: [ResourceOs.WINDOWS],
      distribution: 'Ubuntu',
      username: 'dev',
      password: '${{ secrets.user.WSL_PASSWORD }}',
    },
  ],
};

export class WingetResource extends Resource<WingetConfig> {
  getSettings(): ResourceSettings<WingetConfig> {
    return {
      id: 'winget',
      operatingSystems: [OS.Windows],
      schema,
      parameterSettings: {
        packages: { stateful: new WingetPackagesParameter(), primary: true, destroyItems: true },
      },
      destroy: {
        mode: 'itemsOnly',
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['windows', 'package-manager', 'app-installer', 'msstore', 'apps'],
        homepage: 'https://learn.microsoft.com/windows/package-manager/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleDevTools,
          example2: exampleWithWsl,
        },
      },
    };
  }

  override async refresh(parameters: Partial<WingetConfig>): Promise<Partial<WingetConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('Get-Command winget -ErrorAction Stop | Out-Null');
    return status === SpawnStatus.SUCCESS ? parameters : null;
  }

  override async create(): Promise<void> {
    // winget comes with Windows (App Installer). It can't be installed from a command without winget itself
    throw new Error('winget is not installed. Install or update App Installer from the Microsoft Store (https://apps.microsoft.com/detail/9NBLGGH4NNS1), then apply again.');
  }

  override async destroy(): Promise<void> {
    // winget is part of Windows and is never removed (destroy mode itemsOnly removes the packages instead)
  }
}
