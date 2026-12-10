import {
  CreatePlan, DestroyPlan, ExampleConfig, ModifyPlan, ParameterChange, RefreshContext, Resource,
  ResourceSettings,
  getPty,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { FileUtils } from '../../../../utils/file-utils.js';
import { requiresOnMacOS } from '../../../../utils/requires.js';
import { shellArg } from '../../../../utils/shell-escape.js';
import { untildify } from '../../../../utils/untildify.js';

export const schema = z.object({
  dest: z.string().describe('Directory to create the environment in (e.g. .venv). Relative paths start from cwd.'),
  python: z.string().optional().describe('Python interpreter to create the environment with. Defaults to python3 on your PATH.'),
  noVcsIgnore: z.boolean().optional().describe('Don\'t add a .gitignore inside the environment directory. Defaults to false.'),
  systemSitePackages: z.boolean().optional().describe('Let the environment use packages installed in the system Python. Defaults to false.'),
  symlinks: z.boolean().optional().describe('Link to the Python binaries instead of copying them. Defaults to true.'),
  cwd: z.string().optional().describe('The directory to run virtualenv from, usually the project folder. dest and requirements.txt are resolved from here.'),
  automaticallyInstallRequirementsTxt: z.boolean().optional().meta({ title: 'Install requirements.txt' }).describe('Install requirements.txt from cwd into the environment when it\'s created.'),
})
  .describe('Creates a Python virtual environment for a project with virtualenv, and can install the project\'s requirements.txt into it.');

export type VirtualenvProjectConfig = z.infer<typeof schema>;

const defaultConfig: Partial<VirtualenvProjectConfig> = {
  dest: '.venv',
  automaticallyInstallRequirementsTxt: true,
}

const exampleBasic: ExampleConfig = {
  title: 'Create a virtualenv environment for a project',
  description: 'Create an isolated Python environment in a project directory and install dependencies from requirements.txt.',
  configs: [{
    type: 'virtualenv-project',
    dest: '.venv',
    cwd: '~/projects/my-python-project',
    automaticallyInstallRequirementsTxt: true,
  }]
}

const exampleWithVirtualenv: ExampleConfig = {
  title: 'Install virtualenv and set up a project environment',
  description: 'Install virtualenv and create an isolated environment for a Python project, automatically installing dependencies from requirements.txt.',
  configs: [
    {
      type: 'virtualenv',
    },
    {
      type: 'virtualenv-project',
      dest: '.venv',
      cwd: '~/projects/my-python-project',
      automaticallyInstallRequirementsTxt: true,
      dependsOn: ['virtualenv'],
    },
  ]
}

// TODO: Remove path.resolve from cwd.
export class VirtualenvProject extends Resource<VirtualenvProjectConfig> {

  getSettings(): ResourceSettings<VirtualenvProjectConfig> {
    return {
      id: 'virtualenv-project',
      requires: requiresOnMacOS('xcode-tools'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        dest: { type: 'directory' },
        python: { type: 'string', setting: true, primary: true },
        noVcsIgnore: { type: 'boolean', setting: true },
        systemSitePackages: { type: 'boolean', setting: true },
        symlinks: { type: 'boolean', setting: true },
        cwd: { type: 'directory', setting: true },
        automaticallyInstallRequirementsTxt: { type: 'boolean', setting: true },
      },
      allowMultiple: {
        identifyingParameters: ['dest'],
      },
      dependencies: ['virtualenv', 'homebrew', 'pyenv', 'git-repository'],
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['python', 'virtual-environment'],
        homepage: 'https://virtualenv.pypa.io',
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleWithVirtualenv,
        },
      },
    }
  }

  async refresh(parameters: Partial<VirtualenvProjectConfig>, context: RefreshContext<VirtualenvProjectConfig>): Promise<Partial<VirtualenvProjectConfig> | Partial<VirtualenvProjectConfig>[] | null> {
    const dir = parameters.cwd
      ? path.join(parameters.cwd, parameters.dest!)
      : parameters.dest!;

    if (!(await FileUtils.exists(dir))) {
      return null;
    }

    if (!(await FileUtils.exists(path.join(dir, 'pyvenv.cfg')))) {
      return null;
    }

    return parameters;
  }

  async create(plan: CreatePlan<VirtualenvProjectConfig>): Promise<void> {
    const $ = getPty();
    const desired = plan.desiredConfig;

    const command = 'virtualenv ' +
      (desired.python ? `-p ${shellArg(untildify(desired.python))} ` : '-p $(which python3) ') +
      (desired.noVcsIgnore ? `--no-vcs-ignore=${desired.noVcsIgnore} ` : '') +
      (desired.systemSitePackages ? `--system-site-packages=${desired.systemSitePackages} ` : '') +
      (desired.symlinks ? `--symlinks=${desired.symlinks} ` : '') +
      shellArg(untildify(desired.dest));

    await $.spawn(command, { cwd: desired.cwd ?? undefined, interactive: true });

    if (desired.automaticallyInstallRequirementsTxt) {
      await $.spawn(`source ${shellArg(`${untildify(desired.dest)}/bin/activate`)}; pip install -r requirements.txt`, { cwd: desired.cwd, interactive: true });
    }
  }

  async destroy(plan: DestroyPlan<VirtualenvProjectConfig>): Promise<void> {
    const current = plan.currentConfig;

    const dir = current.cwd
      ? path.join(current.cwd, current.dest!)
      : current.dest!;
    
    await fs.rm(dir, { recursive: true, force: true });
  }

}
