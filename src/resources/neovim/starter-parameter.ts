import { ParameterSetting, Plan, SpawnStatus, StatefulParameter, Utils, getPty } from '@codifycli/plugin-core';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import type { NeovimConfig } from './neovim.js';
import {
  LAZYVIM_MIN_VERSION,
  STARTERS,
  Starter,
  backupPath,
  detectStarter,
  isAtLeast,
  nvimConfigDir,
  nvimDataDirs,
  parseNvimVersion,
} from './neovim-utils.js';

async function readIfExists(file: string): Promise<string | undefined> {
  return (await FileUtils.fileExists(file)) ? fs.readFile(file, 'utf8') : undefined;
}

export async function readStarter(): Promise<Starter | null> {
  const dir = nvimConfigDir();
  return detectStarter({
    initLua: await readIfExists(path.join(dir, 'init.lua')),
    lazyLua: await readIfExists(path.join(dir, 'lua', 'config', 'lazy.lua')),
  });
}

/**
 * A ready made configuration in ~/.config/nvim: LazyVim's starter or kickstart.nvim. Codify unpacks the starter from
 * GitHub (no .git folder, so the config is yours to change and commit). What's in the folder before is moved to
 * nvim.bak first, with the plugin, state and cache folders, as LazyVim's install guide says.
 */
export class NeovimStarterParameter extends StatefulParameter<NeovimConfig, Starter> {
  getSettings(): ParameterSetting {
    return { type: 'string' };
  }

  async refresh(): Promise<Starter | null> {
    return readStarter();
  }

  async add(valueToAdd: Starter, _plan: Plan<NeovimConfig>): Promise<void> {
    await this.writeStarter(valueToAdd);
  }

  async modify(newValue: Starter, _previousValue: Starter, _plan: Plan<NeovimConfig>): Promise<void> {
    await this.writeStarter(newValue);
  }

  async remove(): Promise<void> {
    // The configuration is the user's from the moment it is unpacked: it stays
    Utils.log(`Keeping ${nvimConfigDir()}: it's your Neovim configuration now.`);
  }

  private async writeStarter(starter: Starter): Promise<void> {
    const $ = getPty();
    if (starter === 'lazyvim') {
      const { data } = await $.spawnSafe('nvim --version', { interactive: true });
      const version = parseNvimVersion(data);
      if (version && !isAtLeast(version, LAZYVIM_MIN_VERSION)) {
        throw new Error(`LazyVim needs Neovim ${LAZYVIM_MIN_VERSION} or newer, and the nvim on your PATH is ${version.join('.')}. It probably came from your distribution's package manager: uninstall it (for example sudo apt remove neovim) and apply again, and Codify installs the current release.`);
      }
    }

    const dir = nvimConfigDir();
    await this.moveAway(dir);
    for (const dataDir of nvimDataDirs()) {
      await this.moveAway(dataDir);
    }

    if ((await $.spawnSafe('which tar')).status !== SpawnStatus.SUCCESS) {
      await Utils.installViaPkgMgr('tar');
    }

    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-neovim-'));
    try {
      const archive = path.join(temporaryDir, 'starter.tar.gz');
      await downloadFile(STARTERS[starter].archive, archive);
      await fs.mkdir(dir, { recursive: true });
      await $.spawn(`tar -xzf ${shellArg(archive)} -C ${shellArg(dir)} --strip-components=1`);
      Utils.log(`Unpacked the ${STARTERS[starter].name} starter into ${dir}. Neovim downloads its plugins the first time you open it.`);
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }

  private async moveAway(dir: string): Promise<void> {
    if (!(await FileUtils.dirExists(dir))) {
      return;
    }

    if ((await fs.readdir(dir)).length === 0) {
      await fs.rm(dir, { recursive: true, force: true });
      return;
    }

    const backup = backupPath(dir, existsSync);
    await fs.rename(dir, backup);
    Utils.log(`Moved ${dir} to ${backup}`);
  }
}
