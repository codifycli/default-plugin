import { ArrayStatefulParameter, PackageManager, ParameterSetting, Plan, SpawnStatus, StatefulParameter, Utils, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';

import { shellArg } from '../../utils/shell-escape.js';
import type { LmStudioConfig } from './lm-studio.js';
import { lmsBinary, normalizeModelKey, parseLmsList } from './lms.js';

const APP_PATH = '/Applications/LM Studio.app';

/** Models downloaded with `lms get`. LM Studio has no command to delete one, so removing a model from the list keeps it. */
export class LmStudioModelsParameter extends ArrayStatefulParameter<LmStudioConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: (desired: string, current: string) => normalizeModelKey(desired) === normalizeModelKey(current),
    };
  }

  async refresh(): Promise<string[] | null> {
    // `lms` starts the LM Studio daemon itself when it isn't running
    const { status, data } = await getPty().spawnSafe(`${shellArg(lmsBinary())} ls --json`);
    return status === SpawnStatus.SUCCESS ? parseLmsList(data) : null;
  }

  async addItem(item: string, _plan: Plan<LmStudioConfig>): Promise<void> {
    // --yes picks the variant LM Studio recommends for this computer (GGUF, or MLX on Apple Silicon)
    await getPty().spawn(`${shellArg(lmsBinary())} get ${shellArg(item)} --yes`, { interactive: true });
  }

  async removeItem(item: string, _plan: Plan<LmStudioConfig>): Promise<void> {
    Utils.log(`Kept the model ${item}: LM Studio can't delete models from the command line. Delete it in the app's My Models tab, or from ~/.lmstudio/models.`);
  }
}

/** The LM Studio desktop app, from Homebrew. macOS on Apple Silicon only. */
export class LmStudioAppParameter extends StatefulParameter<LmStudioConfig, boolean> {
  getSettings(): ParameterSetting {
    return { type: 'boolean' };
  }

  async refresh(): Promise<boolean | null> {
    if (!Utils.isMacOS()) return null;
    try {
      await fs.access(APP_PATH);
      return true;
    } catch {
      return false;
    }
  }

  async add(value: boolean): Promise<void> {
    if (!value) return;
    if (!Utils.isMacOS()) {
      Utils.log('The LM Studio desktop app is only installed on macOS. On Linux, LM Studio runs headless: use `lms` in the terminal.');
      return;
    }

    await Utils.installViaPkgMgr('lm-studio', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
  }

  async modify(newValue: boolean): Promise<void> {
    if (newValue) {
      await this.add(true);
    } else {
      await this.remove(true);
    }
  }

  async remove(value: boolean): Promise<void> {
    if (!value || !Utils.isMacOS()) return;
    await Utils.uninstallViaPkgMgr('lm-studio', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
  }
}
