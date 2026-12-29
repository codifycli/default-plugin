import { ParameterSetting, SpawnStatus, StatefulParameter, Utils, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import type { LazygitConfig } from './lazygit.js';
import {
  LazygitSettings,
  defaultConfigDir,
  leafPaths,
  parseConfigDir,
  parseConfigFile,
  pickSettings,
  removedPaths,
  updateConfigFile,
} from './lazygit-utils.js';

/**
 * lazygit's settings in its config.yml. The listed settings are merged into the file (comments and the other
 * settings are kept), and only they are read back.
 */
export class LazygitConfigParameter extends StatefulParameter<LazygitConfig, LazygitSettings> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  override async refresh(desired: LazygitSettings | null): Promise<LazygitSettings | null> {
    const contents = await readConfig(await configFile());
    return pickSettings(parseConfigFile(contents), desired ?? {});
  }

  async add(valueToAdd: LazygitSettings): Promise<void> {
    await writeConfig(valueToAdd, []);
  }

  async modify(newValue: LazygitSettings, previousValue: LazygitSettings): Promise<void> {
    await writeConfig(newValue, removedPaths(newValue, previousValue));
  }

  async remove(valueToRemove: LazygitSettings): Promise<void> {
    await writeConfig({}, leafPaths(valueToRemove));
  }
}

/** config.yml in the folder lazygit itself reports, so CONFIG_DIR and XDG_CONFIG_HOME are respected */
export async function configFile(): Promise<string> {
  const { status, data } = await getPty().spawnSafe('lazygit --print-config-dir', { interactive: true });
  const dir = status === SpawnStatus.SUCCESS ? parseConfigDir(data) : null;
  return path.join(
    dir ?? defaultConfigDir(os.homedir(), { CONFIG_DIR: process.env.CONFIG_DIR, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME }, Utils.isMacOS()),
    'config.yml',
  );
}

async function readConfig(file: string): Promise<string> {
  try {
    return await fs.readFile(file, 'utf8');
  } catch {
    return '';
  }
}

async function writeConfig(set: LazygitSettings, remove: string[][]): Promise<void> {
  const file = await configFile();
  const contents = await readConfig(file);
  const updated = updateConfigFile(contents, set, remove);
  if (updated === contents) {
    return;
  }

  if (updated === '') {
    Utils.log(`Removing ${file}: it only held the settings Codify wrote`);
    await fs.rm(file, { force: true });
    return;
  }

  Utils.log(`Writing lazygit settings to ${file}`);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, updated, 'utf8');
}
