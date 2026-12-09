import { ParameterSetting, Plan, StatefulParameter, getPty } from '@codifycli/plugin-core';

import { PipSyncConfig } from './pip-sync.js';
import { shellArg, shellArgs } from '../../../utils/shell-escape.js';
import { untildify } from '../../../utils/untildify.js';

export class RequirementFilesParameter extends StatefulParameter<PipSyncConfig, string[]> {
  getSettings(): ParameterSetting {
    return {
      type: 'array',
      itemType: 'directory',
      canModify: true,
    }
  }

  async refresh(desired: null | string[], config: Partial<PipSyncConfig>): Promise<null | string[]> {
    if (!desired || desired?.length === 0) {
      return null;
    }
    
    const pty = getPty();
    const { status } = await pty.spawnSafe(
      this.appendVirtualEnv(`pip-sync -n ${shellArgs(desired.map((f) => untildify(f)))}`, config.virtualEnv),
      { cwd: config.cwd ?? undefined }
    )
    return status === 'error' ? null : desired;
  }

  async add(valueToAdd: string[], plan: Plan<PipSyncConfig>): Promise<void> {
    const $ = getPty();
    await $.spawn(
      this.appendVirtualEnv(`pip-sync ${shellArgs(valueToAdd.map((f) => untildify(f)))}`, plan.desiredConfig?.virtualEnv),
      { cwd: plan.desiredConfig?.cwd ?? undefined, interactive: true }
    )
  }

  async modify(newValue: string[], _: string[], plan: Plan<PipSyncConfig>): Promise<void> {
    const $ = getPty();
    await $.spawn(
      this.appendVirtualEnv(`pip-sync ${shellArgs(newValue.map((f) => untildify(f)))}`, plan.desiredConfig?.virtualEnv),
      { cwd: plan.desiredConfig?.cwd ?? undefined, interactive: true }
    )
  }

  async remove(valueToRemove: string[], plan: Plan<PipSyncConfig>): Promise<void> {
    const $ = getPty();
    await $.spawn(
      this.appendVirtualEnv(`pip-sync ${shellArgs(valueToRemove.map((f) => untildify(f)))}`, plan.currentConfig?.virtualEnv),
      { cwd: plan.currentConfig?.cwd ?? undefined, interactive: true }
    )
  }

  private appendVirtualEnv(command: string, virtualEnv?: string): string {
    if (!virtualEnv) {
      return command;
    }

    return `( set -e; source ${shellArg(`${untildify(virtualEnv)}/bin/activate`)}; ${command} --python-executable ${shellArg(`${untildify(virtualEnv)}/bin/python`)}; deactivate )`
  }
}
