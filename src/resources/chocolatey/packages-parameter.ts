import { ApplyNotes, ArrayStatefulParameter, CodifyCliSender, Plan, getPty, psQuote } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { ChocolateyConfig } from './chocolatey.js';
import {
  CHOCO_EXE,
  chocoCommand,
  chocoInstallCommand,
  chocoListArgs,
  chocoSucceeded,
  chocoUninstallCommand,
  isSameChocoPackage,
  needsRestart,
  parseChocoList,
} from './chocolatey-utils.js';

export class ChocolateyPackagesParameter extends ArrayStatefulParameter<ChocolateyConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: isSameChocoPackage,
    };
  }

  /** The list goes through a file: it can be hundreds of lines, and the end of a long pty output can be lost */
  async refresh(desired: string[] | null): Promise<string[] | null> {
    const $ = getPty();
    const { data: version } = await $.spawnSafe(`& ${CHOCO_EXE} --version`);

    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-choco-'));
    const file = path.join(dir, 'packages.txt');
    try {
      const { data, exitCode } = await $.spawnSafe(
        `${chocoCommand(chocoListArgs(version))} | Set-Content -Encoding UTF8 -LiteralPath ${psQuote(file)}`,
      );
      if (exitCode !== 0) {
        throw new Error(`Unable to list the packages installed with Chocolatey:\n${data}`);
      }

      const installed = parseChocoList(await fs.readFile(file, 'utf8'))
        .map((id) => desired?.find((wanted) => isSameChocoPackage(wanted, id)) ?? id);
      return installed.length > 0 ? installed : null;
    } finally {
      await fs.rm(dir, { force: true, recursive: true });
    }
  }

  async addItem(id: string, _plan: Plan<ChocolateyConfig>): Promise<void> {
    const $ = getPty();
    const { data, exitCode } = await $.spawnSafe(chocoInstallCommand(id), { requiresRoot: true });
    if (!chocoSucceeded(exitCode)) {
      throw new Error(`Unable to install ${id} with Chocolatey (exit code ${exitCode}):\n${data}`);
    }

    if (needsRestart(exitCode)) {
      CodifyCliSender.sendApplyNote(`${id} needs a restart of Windows to finish installing. ${ApplyNotes.RESTART_REQUIRED}`, 'chocolatey');
    }
  }

  async removeItem(id: string, _plan: Plan<ChocolateyConfig>): Promise<void> {
    const $ = getPty();
    const { data, exitCode } = await $.spawnSafe(chocoUninstallCommand(id), { requiresRoot: true });
    if (!chocoSucceeded(exitCode)) {
      throw new Error(`Unable to uninstall ${id} with Chocolatey (exit code ${exitCode}):\n${data}`);
    }
  }
}
