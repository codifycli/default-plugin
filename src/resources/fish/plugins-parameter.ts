import { ArrayStatefulParameter, Plan, SpawnStatus, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { ensureCurl } from '../../utils/ensure-curl.js';
import { shellArg } from '../../utils/shell-escape.js';
import type { FishConfig } from './fish.js';
import { FISHER_PLUGIN, FISHER_URL, fishQuote, isSamePlugin, parseFisherList } from './fish-utils.js';

/** Runs a fish command. interactive: the zsh/bash RC puts Homebrew's fish on PATH during an apply. */
async function fish(command: string) {
  return getPty().spawnSafe(`fish -c ${shellArg(command)}`, { interactive: true });
}

export async function hasFisher(): Promise<boolean> {
  return (await fish('type -q fisher')).status === SpawnStatus.SUCCESS;
}

/** The plugins fisher has installed, without fisher itself. null when fisher isn't installed. */
export async function listPlugins(): Promise<string[] | null> {
  if (!(await hasFisher())) {
    return null;
  }

  const { status, data } = await fish('fisher list');
  return status === SpawnStatus.SUCCESS ? parseFisherList(data) : [];
}

/**
 * Installs fisher the way its README does (`curl ... | source && fisher install jorgebucaran/fisher`), with the script
 * downloaded by Node first. Fisher downloads plugins with curl, so curl is installed on Linux when it's missing.
 */
async function ensureFisher(): Promise<void> {
  await ensureCurl();
  if (await hasFisher()) {
    return;
  }

  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-fisher-'));
  try {
    const script = path.join(temporaryDir, 'fisher.fish');
    await downloadFile(FISHER_URL, script);
    await getPty().spawn(`fish -c ${shellArg(`source ${fishQuote(script)}; and fisher install ${FISHER_PLUGIN}`)}`, { interactive: true });
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}

export class FishPluginsParameter extends ArrayStatefulParameter<FishConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: (desired: string, current: string) => isSamePlugin(desired, current),
    };
  }

  async refresh(): Promise<string[] | null> {
    return listPlugins();
  }

  async addItem(item: string, _plan: Plan<FishConfig>): Promise<void> {
    await ensureFisher();
    await getPty().spawn(`fish -c ${shellArg(`fisher install ${fishQuote(item)}`)}`, { interactive: true });
  }

  async removeItem(item: string, _plan: Plan<FishConfig>): Promise<void> {
    if (!(await hasFisher())) {
      return;
    }

    await getPty().spawn(`fish -c ${shellArg(`fisher remove ${fishQuote(item)}`)}`, { interactive: true });
  }
}
