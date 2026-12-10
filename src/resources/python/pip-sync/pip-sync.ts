import { CreatePlan, DestroyPlan, ExampleConfig, getPty, RefreshContext, Resource, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';

import { RequirementFilesParameter } from './requirement-files-parameter.js';
import { requiresOnMacOS } from '../../../utils/requires.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { untildify } from '../../../utils/untildify.js';

export const schema = z.object({
  virtualEnv: z.string().optional().describe('Virtual environment to sync. Without it, pip-sync runs against the active Python.'),
  requirementFiles: z.array(z.string()).describe('Requirements files to sync the environment to, usually generated with pip-compile.'),
  cwd: z.string().optional().describe('Directory to run pip-sync from. requirementFiles and virtualEnv can be relative to it.'),
})
  .describe('Makes a Python environment match your requirements files with pip-sync from pip-tools: missing packages are installed, and packages that aren\'t listed are removed.');

export type PipSyncConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PipSyncConfig> = {
  requirementFiles: ['requirements.txt'],
  cwd: '<Replace me here!>'
}

const exampleWithVirtualenv: ExampleConfig = {
  title: 'Sync packages into a virtualenv',
  description: 'Install pip-tools and sync dependencies from a compiled requirements file into a dedicated virtualenv.',
  configs: [{
    type: 'pip-sync',
    requirementFiles: ['requirements.txt'],
    virtualEnv: '.venv',
    cwd: '<Replace me here!>',
  }]
}

export class PipSync extends Resource<PipSyncConfig> {
  getSettings(): ResourceSettings<PipSyncConfig> {
    return {
      id: 'pip-sync',
      requires: requiresOnMacOS('xcode-tools'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        requirementFiles: { stateful: new RequirementFilesParameter() },
        virtualEnv: { type: 'directory', setting: true },
        cwd: { type: 'directory', setting: true }
      },
      dependencies: ['pyenv', 'pip', 'venv-project', 'virtualenv-project', 'virtualenv'],
      allowMultiple: {
        identifyingParameters: ['virtualEnv'],
      },
      import: {
        disabled: true,
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['python', 'pip-tools', 'requirements'],
        homepage: 'https://github.com/jazzband/pip-tools',
        defaultConfig,
        exampleConfigs: {
          example1: exampleWithVirtualenv,
        },
      },
    };
  }

  async refresh(parameters: Partial<PipSyncConfig>, context: RefreshContext<PipSyncConfig>): Promise<Partial<PipSyncConfig> | Partial<PipSyncConfig>[] | null> {
    const pty = getPty()

    const { status: pipStatus } = await pty.spawnSafe(PipSync.withVirtualEnv('which pip', parameters.virtualEnv), { cwd: parameters.cwd ?? undefined });
    if (pipStatus === 'error') {
      return null;
    }

    const { status: pipSyncStatus } = await pty.spawnSafe(PipSync.withVirtualEnv('which pip-sync', parameters.virtualEnv), { cwd: parameters.cwd ?? undefined })
    return pipSyncStatus === 'error' ? null : parameters;
  }

  async create(plan: CreatePlan<PipSyncConfig>): Promise<void> {
    const $ = getPty();
    await $.spawn(PipSync.withVirtualEnv('pip install pip-tools', plan.desiredConfig.virtualEnv), { cwd: plan.desiredConfig.cwd ?? undefined, interactive: true })
  }

  async destroy(plan: DestroyPlan<PipSyncConfig>): Promise<void> {
    const $ = getPty();
    await $.spawn(PipSync.withVirtualEnv('pip uninstall -y pip-tools', plan.currentConfig.virtualEnv), { cwd: plan.currentConfig.cwd ?? undefined, interactive: true })
  }

  static withVirtualEnv(command: string, virtualEnv?: string, ): string {
    if (!virtualEnv) {
      return command;
    }

    return `( set -e; source ${shellArg(`${untildify(virtualEnv)}/bin/activate`)}; ${command}; deactivate )`;
  }

}
