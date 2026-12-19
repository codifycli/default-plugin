import { ParameterSetting, Plan, StatefulParameter, getPty } from '@codifycli/plugin-core';

import { Pip, PipResourceConfig } from './pip.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { untildify } from '../../../utils/untildify.js';

function virtualEnvOf(plan: Plan<PipResourceConfig>): string | undefined {
  return plan.desiredConfig?.virtualEnv ?? plan.currentConfig?.virtualEnv;
}

export class PipInstallFilesParameter extends StatefulParameter<PipResourceConfig, Array<string>> {
  getSettings(): ParameterSetting {
    return {
      type: 'array',
      itemType: 'directory',
    }
  }

  async refresh(desired: null | string[], config: Partial<PipResourceConfig>): Promise<null | string[]> {
    const $ = getPty();

    return (await Promise.all(desired?.map(async (d) => {
      const { data } = await $.spawnSafe(Pip.withVirtualEnv(`pip -vvv freeze -r ${shellArg(untildify(d))}`, config.virtualEnv))

      if (!data || data.includes('WARNING:')) {
        return null;
      }

      return d;
    }) ?? [])).filter(Boolean) as string[];
  }

  async add(valueToAdd: string[], plan: Plan<PipResourceConfig>): Promise<void> {
    if (valueToAdd.length === 0) {
      return;
    }

    const $ = getPty();
    await $.spawn(Pip.withVirtualEnv(`pip install ${valueToAdd.map((v) => `-r ${shellArg(untildify(v))}`).join(' ')}`, virtualEnvOf(plan)), { interactive: true })
  }

  async modify(newValue: string[], previousValue: string[], plan: Plan<PipResourceConfig>): Promise<void> {
    const $ = getPty();
    const toInstall = newValue.filter((n) => !previousValue.includes(n));
    const toUninstall = previousValue.filter((p) => !newValue.includes(p));

    if (toUninstall.length > 0) {
      await $.spawn(Pip.withVirtualEnv(`pip uninstall -y ${toUninstall.map((v) => `-r ${shellArg(untildify(v))}`).join(' ')}`, virtualEnvOf(plan)), { interactive: true })
    }

    if (toInstall.length > 0) {
      await $.spawn(Pip.withVirtualEnv(`pip install ${toInstall.map((v) => `-r ${shellArg(untildify(v))}`).join(' ')}`, virtualEnvOf(plan)), { interactive: true })
    }
  }

  async remove(valueToRemove: string[], plan: Plan<PipResourceConfig>): Promise<void> {
    if (valueToRemove.length === 0) {
      return;
    }

    const $ = getPty();
    await $.spawn(Pip.withVirtualEnv(`pip uninstall -y ${valueToRemove.map((v) => `-r ${shellArg(untildify(v))}`).join(' ')}`, virtualEnvOf(plan)), { interactive: true })
  }

}
