import { ArrayStatefulParameter, PackageManager, Plan, Utils, getPty, psQuote } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { WingetConfig } from './winget.js';
import { isSameWingetId, parseWingetExport, withDesiredSpelling } from './winget-utils.js';

export class WingetPackagesParameter extends ArrayStatefulParameter<WingetConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: isSameWingetId,
    };
  }

  /**
   * `winget export` writes the installed packages with their exact ids to a file. Parsing `winget list` instead would
   * mean reading a table whose columns are cut to the console's width.
   */
  async refresh(desired: string[] | null): Promise<string[] | null> {
    const $ = getPty();
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-winget-'));
    const file = path.join(dir, 'packages.json');

    try {
      const { data } = await $.spawnSafe(
        `winget export --output ${psQuote(file)} --accept-source-agreements --disable-interactivity`,
        { interactive: true },
      );

      let contents: string;
      try {
        contents = await fs.readFile(file, 'utf8');
      } catch {
        throw new Error(`Unable to list the packages installed with winget (winget export wrote nothing):\n${data}`);
      }

      const installed = withDesiredSpelling(parseWingetExport(contents), desired);
      return installed.length > 0 ? installed : null;
    } finally {
      await fs.rm(dir, { force: true, recursive: true });
    }
  }

  async addItem(id: string, _plan: Plan<WingetConfig>): Promise<void> {
    await Utils.installViaPkgMgr(id, undefined, PackageManager.WINGET);
  }

  async removeItem(id: string, _plan: Plan<WingetConfig>): Promise<void> {
    await Utils.uninstallViaPkgMgr(id, undefined, PackageManager.WINGET);
  }
}
