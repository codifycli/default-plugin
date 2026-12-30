import { ArrayStatefulParameter, Plan, SpawnStatus, Utils, getPty, runPowerShell } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import { windowsFolders } from '../../utils/windows-paths.js';
import {
  FontRecord,
  fontDirectory,
  fontDownloadUrl,
  isFontFile,
  parseRecord,
  recordsDirectory,
  sameFont,
  stringifyRecord,
} from './nerd-fonts-utils.js';
import {
  expandArchiveCommand,
  registerFontsScript,
  registryEntries,
  unregisterFontsScript,
  windowsFontDirectory,
  windowsRecordsDirectory,
} from './nerd-fonts-windows.js';
import type { NerdFontsConfig } from './nerd-fonts.js';

export class NerdFontsParameter extends ArrayStatefulParameter<NerdFontsConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: sameFont,
    };
  }

  async refresh(): Promise<string[] | null> {
    const records = await readRecords();
    const fonts: string[] = [];
    for (const record of records) {
      // A font counts as installed while any of its files is still there
      for (const file of [...record.installed, ...record.existing]) {
        if (await FileUtils.fileExists(file)) {
          fonts.push(record.font);
          break;
        }
      }
    }

    return fonts;
  }

  async addItem(font: string, _plan: Plan<NerdFontsConfig>): Promise<void> {
    const $ = getPty();
    // macOS and Windows keep every font in one folder; Linux gives each font a folder of its own
    const sharedFolder = Utils.isMacOS() || Utils.isWindows();
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-nerd-font-'));

    try {
      const archive = path.join(temporaryDir, `${font}.zip`);
      try {
        await downloadFile(fontDownloadUrl(font), archive);
      } catch (error) {
        if (error instanceof Error && error.message.includes('HTTP 404')) {
          throw new Error(`There is no Nerd Font named "${font}". The names are the archive names on https://github.com/ryanoasis/nerd-fonts/releases/latest, e.g. JetBrainsMono, FiraCode, Meslo.`);
        }

        throw error;
      }

      const extracted = path.join(temporaryDir, 'extracted');
      await $.spawn(Utils.isWindows()
        ? expandArchiveCommand(archive, extracted)
        : `unzip -o -q ${shellArg(archive)} -d ${shellArg(extracted)}`);

      const destination = fontDestination(font);
      await fs.mkdir(destination, { recursive: true });

      const record: FontRecord = { font, installed: [], existing: [] };
      for (const file of await listFontFiles(extracted)) {
        const target = path.join(destination, path.basename(file));
        // On macOS every font shares ~/Library/Fonts (and on Windows the user's Fonts folder): a file that is already
        // there (a Homebrew cask, a font installed by hand) isn't Codify's
        if (sharedFolder && await FileUtils.fileExists(target) && !(await isRecorded(target))) {
          record.existing.push(target);
          continue;
        }

        await fs.copyFile(file, target);
        record.installed.push(target);
      }

      if (record.installed.length === 0 && record.existing.length === 0) {
        throw new Error(`The ${font} archive has no .ttf or .otf files.`);
      }

      if (record.existing.length > 0) {
        Utils.log(`Leaving ${record.existing.length} ${font} files that were already in ${destination} as they are.`);
      }

      await writeRecord(record);
      if (Utils.isWindows()) {
        await setWindowsRegistration(record.installed, true);
      }

      await refreshFontCache(destination);
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }

  async removeItem(font: string, _plan: Plan<NerdFontsConfig>): Promise<void> {
    const record = (await readRecords()).find((r) => sameFont(r.font, font));
    if (!record) {
      return;
    }

    if (Utils.isWindows()) {
      await setWindowsRegistration(record.installed, false);
    }

    for (const file of record.installed) {
      await fs.rm(file, { force: true }).catch((error: Error) => {
        // Windows: an app that is open can still hold the file
        Utils.log(`Unable to delete ${file} (${error.message}). Close the apps using the font and delete it by hand.`);
      });
    }

    const destination = fontDestination(record.font);
    if (Utils.isLinux()) {
      // The font's own folder, and NerdFonts/ when it was the last one
      await fs.rmdir(destination).catch(() => {});
      await fs.rmdir(path.dirname(destination)).catch(() => {});
    }

    if (record.existing.length > 0) {
      Utils.log(`Leaving the ${record.font} files Codify didn't install.`);
    }

    await fs.rm(recordPath(record.font), { force: true });
    await refreshFontCache(path.dirname(destination));
  }
}

function fontDestination(font: string): string {
  return Utils.isWindows()
    ? windowsFontDirectory(windowsFolders().localAppData)
    : fontDirectory(font, Utils.isMacOS());
}

function recordsFolder(): string {
  return Utils.isWindows()
    ? windowsRecordsDirectory(windowsFolders().localAppData)
    : recordsDirectory(Utils.isMacOS());
}

function recordPath(font: string): string {
  return path.join(recordsFolder(), `${font}.json`);
}

/** Windows: registers the font files for the user (or unregisters them), through a list in a temporary file */
async function setWindowsRegistration(files: string[], register: boolean): Promise<void> {
  if (files.length === 0) {
    return;
  }

  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-fonts-'));
  try {
    const listFile = path.join(temporaryDir, 'fonts.json');
    await fs.writeFile(listFile, JSON.stringify(registryEntries(files)), 'utf8');
    const { exitCode, stderr } = await runPowerShell(register ? registerFontsScript(listFile) : unregisterFontsScript(listFile));
    if (exitCode !== 0) {
      throw new Error(`Unable to ${register ? 'register' : 'unregister'} the fonts with Windows: ${stderr}`);
    }
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}

async function readRecords(): Promise<FontRecord[]> {
  const directory = recordsFolder();
  let files: string[];
  try {
    files = await fs.readdir(directory);
  } catch {
    return [];
  }

  const records: FontRecord[] = [];
  for (const file of files.filter((f) => f.endsWith('.json')).sort()) {
    const record = parseRecord(await fs.readFile(path.join(directory, file), 'utf8'));
    if (record) {
      records.push(record);
    }
  }

  return records;
}

async function isRecorded(file: string): Promise<boolean> {
  return (await readRecords()).some((r) => r.installed.includes(file));
}

async function writeRecord(record: FontRecord): Promise<void> {
  const file = recordPath(record.font);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, stringifyRecord(record), 'utf8');
}

async function listFontFiles(directory: string): Promise<string[]> {
  const entries = await fs.readdir(directory, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && isFontFile(e.name))
    .map((e) => path.join(e.parentPath, e.name))
    .sort();
}

/** Linux apps find new fonts once fontconfig's cache is rebuilt. macOS picks them up by itself. */
async function refreshFontCache(directory: string): Promise<void> {
  if (!Utils.isLinux()) {
    return;
  }

  const $ = getPty();
  if ((await $.spawnSafe('which fc-cache')).status !== SpawnStatus.SUCCESS) {
    Utils.log('fc-cache isn\'t installed (it comes with fontconfig), so apps may only see the new fonts after a restart.');
    return;
  }

  await $.spawnSafe(`fc-cache -f ${shellArg(directory)}`);
}
