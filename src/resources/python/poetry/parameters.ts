import { ArrayStatefulParameter, ParameterSetting, SpawnStatus, StatefulParameter, getPty } from '@codifycli/plugin-core';

import { shellArg } from '../../../utils/shell-escape.js';
import type { PoetryConfig } from './poetry.js';
import { ConfigValue, diffConfig, isInstalledWithPipx, parseConfigValue, parsePlugins, pluginName } from './poetry-utils.js';

type Settings = Record<string, ConfigValue>;

/**
 * Poetry's global settings (config.toml), set with `poetry config <key> <value>` so Poetry checks each value and
 * writes the file wherever it keeps it on this system. Only the listed settings are read back; the rest are left
 * alone.
 */
export class PoetryConfigParameter extends StatefulParameter<PoetryConfig, Settings> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  override async refresh(desired: Settings | null): Promise<Settings | null> {
    const $ = getPty();
    const current: Settings = {};
    for (const [key, value] of Object.entries(desired ?? {})) {
      const { status, data } = await $.spawnSafe(`poetry config ${shellArg(key)} --no-ansi`, { interactive: true });
      if (status !== SpawnStatus.SUCCESS) {
        continue;
      }

      const parsed = parseConfigValue(data, value);
      if (parsed !== undefined) {
        current[key] = parsed;
      }
    }

    return current;
  }

  async add(valueToAdd: Settings): Promise<void> {
    await setAll(valueToAdd);
  }

  async modify(newValue: Settings, previousValue: Settings): Promise<void> {
    const { changed, removed } = diffConfig(newValue, previousValue);
    await unsetAll(removed);
    await setAll(changed);
  }

  async remove(valueToRemove: Settings): Promise<void> {
    await unsetAll(Object.keys(valueToRemove));
  }
}

async function setAll(settings: Settings): Promise<void> {
  const $ = getPty();
  for (const [key, value] of Object.entries(settings)) {
    await $.spawn(`poetry config ${shellArg(key)} ${shellArg(String(value))} --no-ansi`, { interactive: true });
  }
}

async function unsetAll(keys: string[]): Promise<void> {
  const $ = getPty();
  for (const key of keys) {
    await $.spawnSafe(`poetry config ${shellArg(key)} --unset --no-ansi`, { interactive: true });
  }
}

/**
 * Poetry plugins (poetry-plugin-export, poetry-plugin-shell...). They live in Poetry's own environment, so they are
 * added with `pipx inject poetry` when pipx installed Poetry (what Poetry's docs say to do), and with
 * `poetry self add` otherwise.
 */
export class PoetryPluginsParameter extends ArrayStatefulParameter<PoetryConfig, string> {
  getSettings(): ParameterSetting {
    return {
      type: 'array',
      isElementEqual: (desired: string, current: string) => pluginName(desired) === pluginName(current),
    };
  }

  override async refresh(): Promise<string[] | null> {
    const { status, data } = await getPty().spawnSafe('poetry self show plugins --no-ansi', { interactive: true });
    return status === SpawnStatus.SUCCESS ? parsePlugins(data) : null;
  }

  async addItem(item: string): Promise<void> {
    const command = (await poetryFromPipx())
      ? `pipx inject poetry ${shellArg(item)}`
      : `poetry self add ${shellArg(item)} --no-ansi`;
    await getPty().spawn(command, { interactive: true });
  }

  async removeItem(item: string): Promise<void> {
    const name = pluginName(item);
    const command = (await poetryFromPipx())
      ? `pipx uninject poetry ${shellArg(name)}`
      : `poetry self remove ${shellArg(name)} --no-ansi`;
    await getPty().spawn(command, { interactive: true });
  }
}

export async function poetryFromPipx(): Promise<boolean> {
  const { status, data } = await getPty().spawnSafe('pipx list --short', { interactive: true });
  return status === SpawnStatus.SUCCESS && isInstalledWithPipx(data);
}
