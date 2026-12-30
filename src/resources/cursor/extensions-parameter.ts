import { ParameterSetting, Plan, SpawnStatus, StatefulParameter, Utils, getPty } from '@codifycli/plugin-core';
import path from 'node:path';

import { CURSOR_LOCAL_BIN, CursorConfig } from './cursor.js';
import { cursorWindowsCliCandidates, findCursorCliInApps, pathExists } from './cursor-paths.js';
import { shellArg } from '../../utils/shell-escape.js';
import { outputLines, programCommand, windowsFolders } from '../../utils/windows-paths.js';

async function resolveCursorBinary(directory?: string | null): Promise<string> {
  const $ = getPty();

  if (Utils.isMacOS()) {
    // Use the CLI inside the app bundle so it works right after install, without a new shell session.
    const inBundle = await findCursorCliInApps(directory ?? '/Applications');
    if (inBundle) return inBundle;
  } else if (Utils.isWindows()) {
    // The launcher of the install, which works before the installer's Path change reaches new processes
    for (const candidate of cursorWindowsCliCandidates(windowsFolders().localAppData)) {
      if (await pathExists(candidate)) return candidate;
    }

    return 'cursor';
  } else {
    // AppImage installs put the binary in the install directory.
    const candidate = path.join(directory ?? CURSOR_LOCAL_BIN, 'cursor');
    const check = await $.spawnSafe(`test -x ${shellArg(candidate)}`);
    if (check.status === SpawnStatus.SUCCESS) return candidate;
  }

  // Fall back to the cursor command on PATH (Homebrew's link on macOS, /usr/bin/cursor from apt or dnf).
  const which = await $.spawnSafe('which cursor', { interactive: true });
  if (which.status === SpawnStatus.SUCCESS && which.data) return which.data.trim().split('\n').at(-1)!.trim();
  return 'cursor';
}

export class ExtensionsParameter extends StatefulParameter<CursorConfig, string[]> {
  getSettings(): ParameterSetting {
    return {
      type: 'array',
      isElementEqual(desired, current) {
        return desired.toLowerCase() === current.toLowerCase();
      },
    };
  }

  override async refresh(desired: string[] | null, config: Partial<CursorConfig>): Promise<string[] | null> {
    const $ = getPty();
    const cursor = await resolveCursorBinary(config.directory);
    const result = await $.spawnSafe(programCommand(cursor, ['--list-extensions']));
    if (result.status !== SpawnStatus.SUCCESS || result.data == null) {
      return null;
    }
    return outputLines(result.data);
  }

  async add(valueToAdd: string[], plan: Plan<CursorConfig>): Promise<void> {
    const $ = getPty();
    const cursor = await resolveCursorBinary(plan.desiredConfig?.directory);
    for (const ext of valueToAdd) {
      await $.spawn(programCommand(cursor, ['--install-extension', ext]), { interactive: true });
    }
  }

  async modify(newValue: string[], previousValue: string[], plan: Plan<CursorConfig>): Promise<void> {
    const toAdd = newValue.filter((n) => !previousValue.some((p) => p.toLowerCase() === n.toLowerCase()));
    const toRemove = previousValue.filter((p) => !newValue.some((n) => n.toLowerCase() === p.toLowerCase()));
    await this.remove(toRemove, plan);
    await this.add(toAdd, plan);
  }

  async remove(valueToRemove: string[], plan: Plan<CursorConfig>): Promise<void> {
    const $ = getPty();
    const cursor = await resolveCursorBinary(plan.desiredConfig?.directory ?? plan.currentConfig?.directory);
    for (const ext of valueToRemove) {
      await $.spawnSafe(programCommand(cursor, ['--uninstall-extension', ext]));
    }
  }
}
