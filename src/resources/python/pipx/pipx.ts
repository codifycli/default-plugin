import {
  ExampleConfig,
  FileUtils,
  PackageManager,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';

import { PipxPackagesParameter } from './packages-parameter.js';
import { DEFAULT_PIPX_BIN_DIR } from './pipx-utils.js';

const REQUIREMENT_REGEX = /^[A-Za-z\d][^\s'"`$\\;|&<>]*$/;

export const schema = z.object({
  packages: z.array(z.union([
    z.string()
      .regex(REQUIREMENT_REGEX)
      .describe('A package from PyPI, with an optional version spec used to install it, e.g. "poetry" or "black==24.10.0".'),
    z.object({
      name: z.string()
        .regex(REQUIREMENT_REGEX)
        .describe('The package from PyPI, with an optional version spec used to install it, e.g. "ansible".'),
      includeDeps: z.boolean()
        .optional()
        .describe('Also put the commands of its dependencies on your PATH (pipx install --include-deps). Ansible needs it: ansible-playbook comes from its ansible-core dependency.'),
      inject: z.array(z.string().regex(REQUIREMENT_REGEX).describe('A package to add to the app\'s environment, e.g. "argcomplete".'))
        .optional()
        .describe('Extra packages to install into the app\'s own environment (pipx inject), like plugins or libraries its scripts import, e.g. ["poetry-plugin-export"].'),
    }).describe('A package with install options.'),
  ]))
    .optional()
    .describe('Python command line apps to install with pipx, each in its own virtual environment, e.g. ["poetry", "httpie", { "name": "ansible", "includeDeps": true }]. Apps you installed with pipx yourself stay.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/python/pipx/README.md' })
  .describe('Installs pipx, which installs Python command line apps like Poetry, Ansible, black or httpie each in its own virtual environment and puts their commands on your PATH, so they never clash with each other or with the system Python.');

export type PipxConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PipxConfig> = {
  packages: [],
};

const exampleTools: ExampleConfig = {
  title: 'Python command line tools',
  description: 'Install Poetry, httpie and pre-commit with pipx, each isolated in its own environment so upgrading one never breaks another.',
  configs: [{
    type: 'pipx',
    packages: ['poetry', 'httpie', 'pre-commit'],
  }],
};

const exampleAnsible: ExampleConfig = {
  title: 'Ansible with linting',
  description: 'Install Ansible the way its docs recommend (with the ansible-core commands on your PATH and argcomplete for tab completion), plus ansible-lint.',
  configs: [{
    type: 'pipx',
    packages: [
      { name: 'ansible', includeDeps: true, inject: ['argcomplete'] },
      'ansible-lint',
    ],
  }],
};

export class PipxResource extends Resource<PipxConfig> {
  getSettings(): ResourceSettings<PipxConfig> {
    return {
      id: 'pipx',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        packages: { stateful: new PipxPackagesParameter(), order: 1, primary: true, destroyItems: true },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['python', 'pip', 'pypi', 'cli', 'package-manager', 'virtualenv', 'poetry', 'ansible', 'externally-managed-environment'],
        homepage: 'https://pipx.pypa.io',
        alternatives: ['uv'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleTools,
          example2: exampleAnsible,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<PipxConfig> | null> {
    const { status } = await getPty().spawnSafe('pipx --version');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  override async create(): Promise<void> {
    await (Utils.isMacOS()
      ? Utils.installViaPkgMgr('pipx', undefined, PackageManager.BREW)
      : Utils.installViaPkgMgr('pipx', { [PackageManager.PACMAN]: { packageName: 'python-pipx' } }));

    // What pipx ensurepath does, through Codify so it is only added once
    const binDir = await pipxBinDir();
    await fs.mkdir(binDir, { recursive: true });
    await FileUtils.addPathToShellRc(binDir, false);
    process.env.PATH = `${binDir}:${process.env.PATH ?? ''}`;
  }

  override async destroy(): Promise<void> {
    await (Utils.isMacOS()
      ? Utils.uninstallViaPkgMgr('pipx', undefined, PackageManager.BREW)
      : Utils.uninstallViaPkgMgr('pipx', { [PackageManager.PACMAN]: { packageName: 'python-pipx' } }));

    const { status, data } = await getPty().spawnSafe('command -v pipx', { interactive: true });
    if (status === SpawnStatus.SUCCESS && data.trim()) {
      Utils.log(`Leaving ${data.trim().split('\n').at(-1)!.trim()}: this pipx was installed by something other than your package manager (pip, for example). Remove it the way you installed it.`);
    }

    // ~/.local/bin is shared with other installers (Claude Code, uv, Poetry's own installer), so its PATH line stays
    Utils.log(`Leaving ${DEFAULT_PIPX_BIN_DIR} on your PATH: other tools install their commands there too.`);
  }
}

/** PIPX_BIN_DIR, which is ~/.local/bin unless the user changed it */
async function pipxBinDir(): Promise<string> {
  const { data, status } = await getPty().spawnSafe('pipx environment --value PIPX_BIN_DIR', { interactive: true });
  const value = data.trim().split('\n').at(-1)?.trim();
  return status === SpawnStatus.SUCCESS && value && value.startsWith('/') ? value : DEFAULT_PIPX_BIN_DIR;
}
