import { getPty, StatefulParameter } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';

import { MISE_ENV, quote } from './mise-cli.js';
import { MiseConfig } from './mise.js';
import { formatSettingValue, globalConfigPath, MiseSettingValue, readSettings } from './mise-utils.js';

type Settings = Record<string, MiseSettingValue>;

/**
 * The [settings] section of the global mise config, managed with `mise settings set` / `unset`, which check the name
 * and the type of each value. Settings the user didn't list are kept.
 */
export class MiseSettingsParameter extends StatefulParameter<MiseConfig, Settings> {
  override async refresh(): Promise<null | Settings> {
    const contents = await fs.readFile(globalConfigPath(), 'utf8').catch(() => '');
    return readSettings(contents);
  }

  override async add(value: Settings): Promise<void> {
    for (const [key, setting] of Object.entries(value)) {
      await set(key, setting);
    }
  }

  override async modify(newValue: Settings, previousValue: Settings): Promise<void> {
    for (const [key, setting] of Object.entries(newValue)) {
      if (formatSettingValue(setting) !== formatSettingValue(previousValue[key] ?? '')) {
        await set(key, setting);
      }
    }

    for (const key of Object.keys(previousValue)) {
      if (!(key in newValue)) {
        await unset(key);
      }
    }
  }

  override async remove(value: Settings): Promise<void> {
    for (const key of Object.keys(value)) {
      await unset(key);
    }
  }
}

async function set(key: string, value: MiseSettingValue): Promise<void> {
  const $ = getPty();
  await $.spawn(`mise settings set ${quote(key)} ${quote(formatSettingValue(value))}`, { env: MISE_ENV, interactive: true });
}

async function unset(key: string): Promise<void> {
  const $ = getPty();
  await $.spawnSafe(`mise settings unset ${quote(key)}`, { env: MISE_ENV, interactive: true });
}
