import { ParameterSetting, Plan, StatefulParameter } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import path from 'node:path';

import { FileUtils } from '../../utils/file-utils.js';
import type { FishConfig } from './fish.js';
import { abbreviationsFile, parseAbbreviations, renderAbbreviations } from './fish-utils.js';

type Abbreviations = Record<string, string>;

async function readFile(): Promise<Abbreviations | null> {
  const file = abbreviationsFile();
  if (!(await FileUtils.fileExists(file))) {
    return null;
  }

  return parseAbbreviations(await fs.readFile(file, 'utf8'));
}

async function writeFile(abbreviations: Abbreviations): Promise<void> {
  const file = abbreviationsFile();
  if (Object.keys(abbreviations).length === 0) {
    await fs.rm(file, { force: true });
    return;
  }

  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, renderAbbreviations(abbreviations), 'utf8');
}

/**
 * fish abbreviations (abbr), written to ~/.config/fish/conf.d/codify-abbreviations.fish. fish reads every file in
 * conf.d when it starts. Abbreviations in the file that the config doesn't list are kept.
 */
export class FishAbbreviationsParameter extends StatefulParameter<FishConfig, Abbreviations> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  async refresh(): Promise<Abbreviations | null> {
    const current = await readFile();
    return current && Object.keys(current).length > 0 ? current : null;
  }

  async add(valueToAdd: Abbreviations, _plan: Plan<FishConfig>): Promise<void> {
    await writeFile({ ...(await readFile()), ...valueToAdd });
  }

  async modify(newValue: Abbreviations, previousValue: Abbreviations, _plan: Plan<FishConfig>): Promise<void> {
    const current = { ...(await readFile()) };
    for (const name of Object.keys(previousValue ?? {})) {
      if (!(name in newValue)) {
        delete current[name];
      }
    }

    await writeFile({ ...current, ...newValue });
  }

  async remove(valueToRemove: Abbreviations, _plan: Plan<FishConfig>): Promise<void> {
    const current = { ...(await readFile()) };
    for (const name of Object.keys(valueToRemove ?? {})) {
      delete current[name];
    }

    await writeFile(current);
  }
}
