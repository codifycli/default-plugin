import { ArrayStatefulParameter, Utils } from '@codifycli/plugin-core';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { untildify } from '../../utils/untildify.js';
import { addVault, obsidianConfigFile, ObsidianJson, parseObsidianJson, registeredVaults, removeVault } from './obsidian-utils.js';
import type { ObsidianConfig } from './obsidian.js';

export function configFile(): string {
  return obsidianConfigFile(process.platform, os.homedir(), process.env.XDG_CONFIG_HOME);
}

async function readConfig(): Promise<ObsidianJson> {
  return parseObsidianJson(await fs.readFile(configFile(), 'utf8').catch(() => undefined));
}

async function writeConfig(json: ObsidianJson): Promise<void> {
  const file = configFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(json), 'utf8');
}

/**
 * Folders opened as vaults, kept in Obsidian's obsidian.json: they show in the vault switcher, and the first one opens
 * when Obsidian starts. Removing one only takes it off the list: the notes stay.
 */
export class VaultsParameter extends ArrayStatefulParameter<ObsidianConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      itemType: 'directory' as const,
    };
  }

  async refresh(): Promise<null | string[]> {
    return registeredVaults(await readConfig());
  }

  async addItem(item: string): Promise<void> {
    const folder = path.resolve(untildify(item));
    await fs.mkdir(folder, { recursive: true });
    const id = crypto.randomBytes(8).toString('hex');
    Utils.log(`Adding ${folder} to Obsidian's vaults in ${configFile()}.`);
    await writeConfig(addVault(await readConfig(), folder, id, Date.now()));
  }

  async removeItem(item: string): Promise<void> {
    const folder = path.resolve(untildify(item));
    Utils.log(`Removing ${folder} from Obsidian's vaults in ${configFile()}. The folder and your notes stay.`);
    await writeConfig(removeVault(await readConfig(), folder));
  }
}
