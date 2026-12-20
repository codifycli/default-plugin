import { ExampleConfig, Resource, ResourceSettings, SpawnStatus, Utils, getPty, psQuote, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceOs } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { CHOCOLATEY_INSTALL_SCRIPT_URL, CHOCO_EXE, CHOCO_PACKAGE_REGEX, uninstallChocolateyScript } from './chocolatey-utils.js';
import { ChocolateyPackagesParameter } from './packages-parameter.js';

export const schema = z.object({
  packages: z.array(z.string().regex(CHOCO_PACKAGE_REGEX).describe('A Chocolatey package id, e.g. git.'))
    .optional()
    .describe('Packages to install from the Chocolatey community repository, by their id (choco search <name> shows it), e.g. ["git", "nodejs-lts", "7zip"].'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/chocolatey/README.md' })
  .describe('Installs Chocolatey, the community package manager for Windows, and Windows apps and tools with it (choco install).');

export type ChocolateyConfig = z.infer<typeof schema>;

const defaultConfig: Partial<ChocolateyConfig> = {
  packages: [],
};

const exampleDevTools: ExampleConfig = {
  title: 'Developer tools with Chocolatey',
  description: 'Install Chocolatey with Git, Node.js LTS, Python and 7-Zip from the community repository.',
  configs: [{
    type: 'chocolatey',
    os: [ResourceOs.WINDOWS],
    packages: ['git', 'nodejs-lts', 'python', '7zip'],
  }],
};

const exampleWithWinget: ExampleConfig = {
  title: 'Chocolatey next to winget',
  description: 'Install apps that winget has with winget, and command line tools that are only packaged for Chocolatey with choco.',
  configs: [
    {
      type: 'winget',
      os: [ResourceOs.WINDOWS],
      packages: ['Microsoft.VisualStudioCode', 'Mozilla.Firefox'],
    },
    {
      type: 'chocolatey',
      os: [ResourceOs.WINDOWS],
      packages: ['make', 'mingw', 'sysinternals'],
    },
  ],
};

export class ChocolateyResource extends Resource<ChocolateyConfig> {
  getSettings(): ResourceSettings<ChocolateyConfig> {
    return {
      id: 'chocolatey',
      operatingSystems: [OS.Windows],
      schema,
      parameterSettings: {
        packages: { stateful: new ChocolateyPackagesParameter(), primary: true, destroyItems: true },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['choco', 'windows', 'package-manager', 'nuget', 'apps'],
        homepage: 'https://chocolatey.org',
        alternatives: ['winget', 'scoop'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleDevTools,
          example2: exampleWithWinget,
        },
      },
    };
  }

  override async refresh(parameters: Partial<ChocolateyConfig>): Promise<Partial<ChocolateyConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe(`if (-not (Test-Path -LiteralPath ${CHOCO_EXE})) { exit 1 }`);
    return status === SpawnStatus.SUCCESS ? parameters : null;
  }

  /** The official install script, run as an administrator (Chocolatey installs to C:\ProgramData\chocolatey) */
  override async create(): Promise<void> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-chocolatey-'));
    try {
      const script = path.join(dir, 'install.ps1');
      await downloadFile(CHOCOLATEY_INSTALL_SCRIPT_URL, script);
      await getPty().spawn(`& ${psQuote(script)}`, { requiresRoot: true });
    } finally {
      await fs.rm(dir, { force: true, recursive: true });
    }

    Utils.log('Installed Chocolatey in C:\\ProgramData\\chocolatey and added its bin folder to the machine Path.');
  }

  override async destroy(): Promise<void> {
    await getPty().spawn(uninstallChocolateyScript(), { requiresRoot: true });
    Utils.log('Removed Chocolatey\'s folder, its environment variables and its bin folder from the Path.');
  }
}
