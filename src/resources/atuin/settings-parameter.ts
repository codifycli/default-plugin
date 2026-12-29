import { ParameterSetting, Plan, SpawnStatus, StatefulParameter, Utils, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';

import { shellArg } from '../../utils/shell-escape.js';
import { AtuinConfig } from './atuin.js';
import {
  Settings,
  configSetType,
  parseClientConfigPath,
  parseConfigPrint,
  removeTomlKey,
} from './atuin-utils.js';

/**
 * Atuin's settings in its config.toml, written with `atuin config set` so the file keeps its comments and Atuin
 * checks every value. Keys you don't list are left alone.
 */
export class AtuinSettingsParameter extends StatefulParameter<AtuinConfig, Settings> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  override async refresh(): Promise<Settings | null> {
    const { status, data } = await getPty().spawnSafe('atuin config print');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    return parseConfigPrint(data);
  }

  async add(valueToAdd: Settings): Promise<void> {
    await setAll(valueToAdd);
  }

  async modify(newValue: Settings, previousValue: Settings): Promise<void> {
    const removed = Object.keys(previousValue).filter((key) => !(key in newValue));
    await removeKeys(removed);

    const changed = Object.fromEntries(Object.entries(newValue).filter(([key, value]) => previousValue[key] !== value));
    await setAll(changed);
  }

  async remove(valueToRemove: Settings, _plan: Plan<AtuinConfig>): Promise<void> {
    await removeKeys(Object.keys(valueToRemove));
  }
}

async function setAll(settings: Settings): Promise<void> {
  const $ = getPty();
  for (const [key, value] of Object.entries(settings)) {
    await $.spawn(`atuin config set --type ${configSetType(value)} ${shellArg(key)} ${shellArg(String(value))}`, { interactive: true });
  }
}

async function removeKeys(keys: string[]): Promise<void> {
  if (keys.length === 0) {
    return;
  }

  const { status, data } = await getPty().spawnSafe('atuin info', { interactive: true });
  const configPath = status === SpawnStatus.SUCCESS ? parseClientConfigPath(data) : null;
  if (!configPath) {
    Utils.log(`Leaving ${keys.join(', ')} in Atuin's config.toml: atuin info didn't say where the file is.`);
    return;
  }

  let contents: string;
  try {
    contents = await fs.readFile(configPath, 'utf8');
  } catch {
    return;
  }

  const updated = keys.reduce((text, key) => removeTomlKey(text, key), contents);
  if (updated !== contents) {
    Utils.log(`Removing ${keys.join(', ')} from ${configPath}`);
    await fs.writeFile(configPath, updated, 'utf8');
  }
}
