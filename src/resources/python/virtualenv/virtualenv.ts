import { CreatePlan, DestroyPlan, ExampleConfig, getPty, Resource, ResourceSettings, Utils, z, PackageManager } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';
import { requiresOnMacOS } from '../../../utils/requires.js';

export const schema = z.object({})
  .describe('Installs virtualenv, a tool for creating Python virtual environments: folders with their own Python and packages, one per project.');


export type VirtualenvConfig = z.infer<typeof schema>;

const exampleWithProject: ExampleConfig = {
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

export class Virtualenv extends Resource<VirtualenvConfig> {

  getSettings(): ResourceSettings<VirtualenvConfig> {
    return {
      id: 'virtualenv',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['homebrew'],
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['python', 'virtual-environment'],
        homepage: 'https://virtualenv.pypa.io',
        exampleConfigs: {
          example1: exampleWithProject,
        },
      },
    }
  }

  async refresh(parameters: Partial<VirtualenvConfig>): Promise<Partial<VirtualenvConfig> | Partial<VirtualenvConfig>[] | null> {
    const pty = getPty()

    const { status } = await pty.spawnSafe('which virtualenv');
    return status === 'error' ? null : parameters;
  }

  async create(plan: CreatePlan<VirtualenvConfig>): Promise<void> {
    await Utils.installViaPkgMgr('virtualenv', { [PackageManager.PACMAN]: { packageName: 'python-virtualenv' } });
  }

  async destroy(plan: DestroyPlan<VirtualenvConfig>): Promise<void> {
    await Utils.uninstallViaPkgMgr('virtualenv', { [PackageManager.PACMAN]: { packageName: 'python-virtualenv' } });
  }
}
