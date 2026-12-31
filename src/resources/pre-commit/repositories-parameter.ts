import { ArrayStatefulParameter, FileUtils, Plan, SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import type { PreCommitConfig } from './pre-commit.js';
import { CONFIG_FILE, isPreCommitHook, normalizeDirectory, starterConfig } from './pre-commit-utils.js';

/** Git repositories with pre-commit's hook installed (`pre-commit install` in each) */
export class RepositoriesParameter extends ArrayStatefulParameter<PreCommitConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      itemType: 'directory' as const,
      isElementEqual: (desired: string, current: string) =>
        normalizeDirectory(desired, os.homedir()) === normalizeDirectory(current, os.homedir()),
    };
  }

  async refresh(desired: string[] | null): Promise<string[] | null> {
    const installed: string[] = [];
    for (const repository of desired ?? []) {
      if (await hasHook(repository)) {
        installed.push(repository);
      }
    }

    return installed;
  }

  async addItem(item: string, plan: Plan<PreCommitConfig>): Promise<void> {
    const directory = normalizeDirectory(item, os.homedir());
    if (!(await hooksFile(directory))) {
      throw new Error(`${item} is not a Git repository. Clone it or run git init there before pre-commit can install its hook.`);
    }

    const configFile = path.join(directory, CONFIG_FILE);
    if (plan.desiredConfig?.createConfig !== false && !(await FileUtils.fileExists(configFile))) {
      Utils.log(`Creating ${configFile} with starter hooks, since the repository has none. Commit it so the hooks run for everyone.`);
      await fs.writeFile(configFile, starterConfig(plan.desiredConfig?.starterHooks ?? ['basic']), 'utf8');
    }

    await getPty().spawn('pre-commit install', { cwd: directory, interactive: true });
  }

  async removeItem(item: string, _plan: Plan<PreCommitConfig>): Promise<void> {
    const directory = normalizeDirectory(item, os.homedir());
    if (!(await FileUtils.dirExists(directory))) {
      return;
    }

    await getPty().spawnSafe('pre-commit uninstall', { cwd: directory, interactive: true });
    if (await FileUtils.fileExists(path.join(directory, CONFIG_FILE))) {
      Utils.log(`Keeping ${path.join(directory, CONFIG_FILE)}: it belongs to the repository.`);
    }
  }
}

/** The repository's pre-commit hook file (git rev-parse resolves worktrees and submodules), or null if it isn't a repository */
async function hooksFile(directory: string): Promise<string | null> {
  if (!(await FileUtils.dirExists(directory))) {
    return null;
  }

  const { data, status } = await getPty().spawnSafe('git rev-parse --path-format=absolute --git-path hooks/pre-commit', { cwd: directory });
  if (status !== SpawnStatus.SUCCESS) {
    return null;
  }

  const line = data.trim().split('\n').pop()?.trim();
  return line ? path.resolve(directory, line) : null;
}

async function hasHook(repository: string): Promise<boolean> {
  const file = await hooksFile(normalizeDirectory(repository, os.homedir()));
  if (!file || !(await FileUtils.fileExists(file))) {
    return false;
  }

  return isPreCommitHook(await fs.readFile(file, 'utf8'));
}
