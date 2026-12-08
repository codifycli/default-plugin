import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  getPty,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';

import { PipInstallFilesParameter } from './install-files.js';
import { requiresOnMacOS } from '../../../utils/requires.js';
import { shellArg, shellArgs } from '../../../utils/shell-escape.js';
import { untildify } from '../../../utils/untildify.js';

export const schema = z.object({
  virtualEnv: z.string().optional().describe('Virtual environment to install into. Without it, packages go to the active Python.'),
  install: z.array(z.union([z.string(), z.looseObject({
    name: z.string().describe('The package name.'),
    version: z.string().optional().describe('The version to install. Omit for the latest version.'),
  })])).describe('Packages to install from PyPI: a name, or an object with a name and a version.'),
  installFiles: z.array(z.string()).optional().describe('Requirements files to install with pip install -r.'),
})
  .describe('Installs Python packages with pip from a list or from requirements files, into the active Python or a virtual environment.');

interface PipListResult {
  name: string;
  version?: string;
}

export type PipResourceConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PipResourceConfig> = {
  install: [],
  installFiles: [],
}

const exampleBasic: ExampleConfig = {
  title: 'Install packages with pip',
  description: 'Install a set of Python packages globally using pip.',
  configs: [{
    type: 'pip',
    install: ['requests', 'boto3', 'click'],
  }]
}

const exampleWithPyenvAndVirtualenv: ExampleConfig = {
  title: 'Full Python setup with pyenv, virtualenv, and pip',
  description: 'Install Python via pyenv, create a project virtualenv, then install packages into it with pip.',
  configs: [
    {
      type: 'pyenv',
      pythonVersions: ['3.12'],
      global: '3.12',
    },
    {
      type: 'virtualenv-project',
      dest: '.venv',
      cwd: '<Replace me here!>',
      automaticallyInstallRequirementsTxt: false,
      dependsOn: ['pyenv'],
    },
    {
      type: 'pip',
      install: ['requests', 'boto3', 'click'],
      virtualEnv: '.venv',
      dependsOn: ['virtualenv-project'],
    },
  ]
}

export class Pip extends Resource<PipResourceConfig> {

  getSettings(): ResourceSettings<PipResourceConfig> {
    return {
      id: 'pip',
      requires: requiresOnMacOS('xcode-tools'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        install: {
          type: 'array',
          itemType: 'object',
          canModify: true,
          isElementEqual: this.isEqual,
          filterInStatelessMode: (desired, current) =>
            current.filter((c) => desired.find((d) => this.isSame(c, d))),
          destroyItems: true,
        },
        installFiles: { stateful: new PipInstallFilesParameter(), },
        virtualEnv: { type: 'directory', setting: true }
      },
      allowMultiple: {
        identifyingParameters: ['virtualEnv'],
      },
      dependencies: ['pyenv', 'git-repository'],
      refreshInput: {
        keys: ['install'],
        requiredParameters: [],
      },
      destroy: {
        mode: 'itemsOnly',
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['python', 'packages', 'requirements'],
        homepage: 'https://pip.pypa.io',
        alternatives: ['uv'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleWithPyenvAndVirtualenv,
        },
      },
    }
  }

  async refresh(parameters: Partial<PipResourceConfig>): Promise<Partial<PipResourceConfig> | Partial<PipResourceConfig>[] | null> {
    const pty = getPty()

    const { status: pipStatus } = await pty.spawnSafe('which pip');
    if (pipStatus === 'error') {
      return null;
    }

    const { status: pipListStatus, data: installedPackages } = await pty.spawnSafe(
      Pip.withVirtualEnv('pip list --format=json --disable-pip-version-check', parameters.virtualEnv)
    )

    if (pipListStatus === 'error') {
      return null;
    }

    // With the way that Codify is currently setup, we must transform the current parameters returned to match the desired if they are the same beforehand.
    // The diffing algo is not smart enough to differentiate between same two items but different (modify) and same two items but same (keep).
    const parsedInstalledPackages = JSON.parse(installedPackages)
      .map(({ name, version }: { name: string; version: string}) => {
        const match = parameters.install?.find((p) => {
          if (typeof p === 'string') {
            return p === name;
          }

          return p.name === name;
        })

        if (!match) {
          return { name, version };
        }

        if (typeof match === 'string') {
          return name;
        }

        if (!match.version) {
          return { name };
        }

        return { name, version };
      });

    return {
      ...parameters,
      install: parsedInstalledPackages,
    }
  }

  // Pip cannot be individually installed. It's installed via installing python. This only installs packages when python is first created.
  async create(plan: CreatePlan<PipResourceConfig>): Promise<void> {
    const { install, virtualEnv } = plan.desiredConfig;

    await this.pipInstall(install, virtualEnv);
  }

  async modify(pc: ParameterChange<PipResourceConfig>, plan: ModifyPlan<PipResourceConfig>): Promise<void> {
    const { install: desiredInstall, virtualEnv } = plan.desiredConfig;
    const { install: currentInstall } = plan.currentConfig;

    const toInstall = (desiredInstall ?? []).filter((d) => !this.findMatchingForModify(d, currentInstall));
    const toUninstall = (currentInstall ?? []).filter((c) => !this.findMatchingForModify(c, desiredInstall));

    if (toUninstall.length > 0) {
      await this.pipUninstall(toUninstall, virtualEnv);
    }

    if (toInstall.length > 0) {
      await this.pipInstall(toInstall, virtualEnv)
    }
  }

  // Pip cannot be individually destroyed.
  async destroy(plan: DestroyPlan<PipResourceConfig>): Promise<void> {}

  private async pipInstall(packages: Array<PipListResult | string>, virtualEnv?: string): Promise<void> {
    const $ = getPty();
    const packagesToInstall = packages.map((p) => {
      if (typeof p === 'string') {
        return p;
      }

      if (!p.version) {
        return p.name
      }

      return `${p.name}===${p.version}`;
    });

    await $.spawn(
      Pip.withVirtualEnv(`pip install ${shellArgs(packagesToInstall)}`, virtualEnv),
      { interactive: true }
    )
  }

  private async pipUninstall(packages: Array<PipListResult | string>, virtualEnv?: string): Promise<void> {
    const $ = getPty();
    const packagesToUninstall = packages.map((p) => {
      if (typeof p === 'string') {
        return p;
      }

      return p.name;
    });

    await $.spawn(
      Pip.withVirtualEnv(`pip uninstall -y ${shellArgs(packagesToUninstall)}`, virtualEnv),
      { interactive: true }
    )
  }

  findMatchingForModify(a: PipListResult | string, bList: Array<PipListResult | string> | null | undefined): PipListResult | string | undefined {
    return (bList ?? []).find((b) => this.isEqual(a, b))
  }

  isEqual(a: PipListResult | string, b: PipListResult | string): boolean {
    if (typeof a === 'string' && typeof b === 'string') {
      return a === b;
    }

    if (!(typeof a === 'object' && typeof b === 'object')) {
      return false;
    }

    if (a.name !== b.name) {
      return false;
    }

    if (a.version && a.version !== b.version) {
      return false
    }

    return true;
  }

  isSame(a: PipListResult | string, b: PipListResult | string): boolean {
    if (typeof a === 'string' && typeof b === 'string') {
      return a === b;
    }

    if (!(typeof a === 'object' && typeof b === 'object')) {
      return false;
    }

    return a.name === b.name;
  }

  static withVirtualEnv(command: string, virtualEnv?: string, ): string {
    if (!virtualEnv) {
      return command;
    }

    return `( set -e; source ${shellArg(`${untildify(virtualEnv)}/bin/activate`)}; ${command}; deactivate )`;
  }
}
