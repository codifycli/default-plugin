import { ParameterSetting, Plan, StatefulParameter, Utils, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import {
  StarshipSettings,
  droppedSettings,
  mergeSettings,
  parseStarshipToml,
  pickSettings,
  readPreset,
  removeSettings,
  starshipTomlPath,
  stringifyStarshipToml,
  stripPresetMarker,
  withPresetMarker,
} from './starship-config.js';
import type { StarshipConfig } from './starship.js';

async function readToml(): Promise<string> {
  const tomlPath = starshipTomlPath();
  return (await FileUtils.fileExists(tomlPath)) ? fs.readFile(tomlPath, 'utf8') : '';
}

async function writeToml(contents: string): Promise<void> {
  const tomlPath = starshipTomlPath();
  await fs.mkdir(path.dirname(tomlPath), { recursive: true });
  await fs.writeFile(tomlPath, contents, 'utf8');
}

/** Merges settings into starship.toml. Keys the config doesn't list are kept, and so is the preset marker. */
async function applySettings(add: StarshipSettings, remove: StarshipSettings = {}): Promise<void> {
  if (Object.keys(add).length === 0 && Object.keys(remove).length === 0) {
    return;
  }

  const contents = await readToml();
  const current = parseStarshipToml(stripPresetMarker(contents));
  const updated = mergeSettings(removeSettings(current, remove), add);
  Utils.log(`Updating ${starshipTomlPath()}`);
  await writeToml(stringifyStarshipToml(updated, readPreset(contents)));
}

/**
 * The preset starship.toml starts from (`starship preset <name>`). Codify writes the preset's name on the first line
 * of the file so the next run knows which one it is. Changing it rewrites the file, then the settings are merged in
 * again.
 */
export class StarshipPresetParameter extends StatefulParameter<StarshipConfig, string> {
  getSettings(): ParameterSetting {
    return { type: 'string' };
  }

  async refresh(): Promise<string | null> {
    return readPreset(await readToml());
  }

  async add(valueToAdd: string, plan: Plan<StarshipConfig>): Promise<void> {
    await this.writePreset(valueToAdd, plan);
  }

  async modify(newValue: string, _previousValue: string, plan: Plan<StarshipConfig>): Promise<void> {
    await this.writePreset(newValue, plan);
  }

  async remove(): Promise<void> {
    // The file stays as it is: only the line naming the preset goes, so Codify stops tracking it
    const contents = await readToml();
    if (readPreset(contents)) {
      await writeToml(stripPresetMarker(contents));
    }
  }

  private async writePreset(preset: string, plan: Plan<StarshipConfig>): Promise<void> {
    const $ = getPty();
    const tomlPath = starshipTomlPath();
    const existing = await readToml();

    // A starship.toml written by hand would be lost: keep a copy
    if (existing.trim() !== '' && !readPreset(existing)) {
      const backup = `${tomlPath}.bak`;
      await fs.copyFile(tomlPath, backup);
      Utils.log(`Copied your starship.toml to ${backup} before writing the ${preset} preset`);
    }

    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-starship-'));
    try {
      const output = path.join(temporaryDir, 'starship.toml');
      const { status, data } = await $.spawnSafe(`starship preset ${shellArg(preset)} -o ${shellArg(output)}`, { interactive: true });
      if (status !== 'success') {
        throw new Error(`Starship has no preset named "${preset}". Run starship preset --list to see them.\n${data}`);
      }

      const presetToml = await fs.readFile(output, 'utf8');
      const settings = plan.desiredConfig?.settings ?? {};
      const contents = Object.keys(settings).length === 0
        ? withPresetMarker(presetToml, preset) // as Starship wrote it, comments included
        : stringifyStarshipToml(mergeSettings(parseStarshipToml(presetToml), settings), preset);

      Utils.log(`Writing the ${preset} preset to ${tomlPath}`);
      await writeToml(contents);
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }
}

/** Keys of starship.toml, merged into the file. Only the keys in the config are compared and changed. */
export class StarshipSettingsParameter extends StatefulParameter<StarshipConfig, StarshipSettings> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  async refresh(desired: StarshipSettings | null): Promise<StarshipSettings | null> {
    const contents = await readToml();
    if (contents.trim() === '') {
      return null;
    }

    let current: StarshipSettings;
    try {
      current = parseStarshipToml(stripPresetMarker(contents));
    } catch {
      return null;
    }

    return desired ? pickSettings(current, desired) : current;
  }

  async add(valueToAdd: StarshipSettings): Promise<void> {
    await applySettings(valueToAdd);
  }

  async modify(newValue: StarshipSettings, previousValue: StarshipSettings): Promise<void> {
    await applySettings(newValue, droppedSettings(previousValue, newValue));
  }

  async remove(valueToRemove: StarshipSettings): Promise<void> {
    await applySettings({}, valueToRemove);
  }
}
