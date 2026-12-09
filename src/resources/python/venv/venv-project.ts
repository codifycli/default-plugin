import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  Resource,
  ResourceSettings,
  getPty,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { FileUtils } from '../../../utils/file-utils.js';
import { requiresOnMacOS } from '../../../utils/requires.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { untildify } from '../../../utils/untildify.js';

export const schema = z.object({
  envDir: z.string().describe('Directory to create the environment in (e.g. .venv). Relative paths start from cwd.'),
  systemSitePackages: z.boolean().optional().describe('Let the environment use packages installed in the system Python.'),
  symlinks: z.boolean().optional().describe('Link to the Python binaries instead of copying them, on platforms where copies are the default.'),
  copies: z.boolean().optional().describe('Copy the Python binaries into the environment instead of symlinking them.'),
  clear: z.boolean().optional().describe('Delete the contents of the environment directory, if it already exists, before creating the environment.'),
  upgrade: z.boolean().optional().describe('Upgrade the environment to the current Python, after Python itself was upgraded in place.'),
  withoutPip: z.boolean().optional().describe('Don\'t install pip into the environment.'),
  prompt: z.string().optional().describe('Prefix shown in your shell prompt while the environment is active. Defaults to the directory name.'),
  upgradeDeps: z.boolean().optional().describe('Upgrade pip and setuptools in the new environment to their latest versions.'),
  cwd: z.string().optional().describe('The directory to run venv from, usually the project folder. envDir and requirements.txt are resolved from here.'),
  automaticallyInstallRequirementsTxt: z.boolean().optional().meta({ title: 'Install requirements.txt' }).describe('Install requirements.txt from cwd into the environment when it\'s created.'),
})
  .describe('Creates a Python virtual environment for a project with the venv module that ships with Python (python -m venv), and can install the project\'s requirements.txt into it.');

export type VenvProjectConfig = z.infer<typeof schema>;

const defaultConfig: Partial<VenvProjectConfig> = {
  envDir: '.venv',
  upgradeDeps: true,
  automaticallyInstallRequirementsTxt: true,
}

const exampleBasic: ExampleConfig = {
  title: 'Create a virtual environment',
  description: 'Create a Python virtual environment in the project directory and automatically install dependencies from requirements.txt.',
  configs: [{
    type: 'venv-project',
    envDir: '.venv',
    cwd: '~/projects/my-project',
    automaticallyInstallRequirementsTxt: true,
    upgradeDeps: true,
  }]
}

const exampleWithRepo: ExampleConfig = {
  title: 'Clone a repo and set up a virtual environment',
  description: 'Clone a Python project and immediately create a virtual environment with its dependencies installed.',
  configs: [
    {
      type: 'git-repository',
      repository: 'git@github.com:org/my-python-project.git',
      directory: '~/projects/my-python-project',
    },
    {
      type: 'venv-project',
      envDir: '.venv',
      cwd: '~/projects/my-python-project',
      automaticallyInstallRequirementsTxt: true,
      upgradeDeps: true,
      dependsOn: ['git-repository'],
    },
  ]
}

export class VenvProject extends Resource<VenvProjectConfig> {

  getSettings(): ResourceSettings<VenvProjectConfig> {
    return {
      id: 'venv-project',
      requires: requiresOnMacOS('xcode-tools'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        envDir: { type: 'directory' },
        systemSitePackages: { type: 'boolean', setting: true },
        symlinks: { type: 'boolean', setting: true },
        copies: { type: 'boolean', setting: true },
        upgrade: { type: 'boolean', setting: true },
        withoutPip: { type: 'boolean', setting: true },
        prompt: { type: 'string', setting: true },
        upgradeDeps: { type: 'boolean', setting: true },
        cwd: { type: 'directory', setting: true },
        automaticallyInstallRequirementsTxt: { type: 'boolean', setting: true },
      },
      allowMultiple: {
        identifyingParameters: ['envDir'],
      },
      dependencies: ['homebrew', 'pyenv', 'git-repository'],
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['python', 'virtual-environment', 'venv'],
        homepage: 'https://docs.python.org/3/library/venv.html',
        alternatives: ['virtualenv-project'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleWithRepo,
        },
      },
    }
  }

  async refresh(parameters: Partial<VenvProjectConfig>): Promise<Partial<VenvProjectConfig> | Partial<VenvProjectConfig>[] | null> {
    const dir = parameters.cwd
      ? path.join(parameters.cwd, parameters.envDir!)
      : parameters.envDir!;

    if (!(await FileUtils.exists(dir))) {
      return null;
    }

    if (!(await FileUtils.exists(path.join(dir, 'pyvenv.cfg')))) {
      return null;
    }

    return parameters;
  }

  async create(plan: CreatePlan<VenvProjectConfig>): Promise<void> {
    const $ = getPty();
    const desired = plan.desiredConfig;

    const command = 'python -m venv ' +
      (desired.systemSitePackages ? '--system-site-packages ' : '') +
      (desired.symlinks ? '--symlinks ' : '') +
      (desired.copies ? '--copies ' : '') +
      (desired.clear ? '--clear ' : '') +
      (desired.upgrade ? '--upgrade ' : '') +
      (desired.withoutPip ? '--without-pip ' : '') +
      (desired.prompt ? `--prompt ${shellArg(desired.prompt)} ` : '') +
      (desired.upgradeDeps ? '--upgrade-deps ' : '') +
      shellArg(untildify(desired.envDir));

    await $.spawn(command, { cwd: desired.cwd ?? undefined, interactive: true });

    if (desired.automaticallyInstallRequirementsTxt) {
      await $.spawn(`source ${shellArg(`${untildify(desired.envDir)}/bin/activate`)}; pip install -r requirements.txt`, { cwd: desired.cwd, interactive: true });
    }
  }

  async destroy(plan: DestroyPlan<VenvProjectConfig>): Promise<void> {
    const current = plan.currentConfig;

    const dir = current.cwd
      ? path.join(current.cwd, current.envDir!)
      : current.envDir!;

    await fs.rm(dir, { recursive: true, force: true });
  }
}
