import { ArrayStatefulParameter, getPty, Plan, SpawnStatus, StatefulParameterSetting } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import path from 'node:path';

import { escapeSingleQuoted } from '../../../utils/shell-escape.js';
import type { OhMyZshConfig } from './oh-my-zsh.js';
import { addPlugin, removePlugin } from './zshrc.js';
import { editZshrc, readOhMyZsh } from './zshrc-file.js';

export interface CustomRepo {
  name: string;
  url: string;
}

export type CustomRepoKind = 'plugins' | 'themes';

/** Compares git URLs: case, a trailing slash or .git and the SSH form (git@host:owner/repo) don't matter */
export function normalizeGitUrl(url: string): string {
  return url
    .trim()
    .replace(/^git@([^:]+):/, 'https://$1/')
    .replace(/^ssh:\/\/git@/, 'https://')
    .replace(/\/+$/, '')
    .replace(/\.git$/, '')
    .toLowerCase();
}

export function isSameRepo(a: CustomRepo, b: CustomRepo): boolean {
  return a.name === b.name && normalizeGitUrl(a.url) === normalizeGitUrl(b.url);
}

/** The git repositories cloned in $ZSH_CUSTOM/<kind>, with their origin URL */
export async function listCustomRepos(customDir: string, kind: CustomRepoKind): Promise<CustomRepo[]> {
  const dir = path.join(customDir, kind);
  let entries: string[];
  try {
    entries = (await fs.readdir(dir, { withFileTypes: true }))
      .filter((e) => e.isDirectory() || e.isSymbolicLink())
      .map((e) => e.name);
  } catch {
    return [];
  }

  const repos = await Promise.all(entries.map(async (name) => {
    const url = await originUrl(path.join(dir, name));
    return url ? { name, url } : null;
  }));

  return repos.filter((r): r is CustomRepo => r !== null);
}

async function originUrl(dir: string): Promise<null | string> {
  try {
    await fs.access(path.join(dir, '.git'));
  } catch {
    return null;
  }

  const $ = getPty();
  const { data, status } = await $.spawnSafe(`git -C '${escapeSingleQuoted(dir)}' remote get-url origin`);
  return status === SpawnStatus.SUCCESS && data.trim() ? data.trim() : null;
}

/**
 * Plugins or themes that don't ship with Oh My Zsh, cloned from git into $ZSH_CUSTOM/plugins/<name> or
 * $ZSH_CUSTOM/themes/<name>. Custom plugins are also turned on (added at the end of plugins=(...)).
 */
export class CustomReposParameter extends ArrayStatefulParameter<OhMyZshConfig, CustomRepo> {
  constructor(private readonly kind: CustomRepoKind) {
    super();
  }

  override getSettings(): StatefulParameterSetting {
    return {
      isElementEqual: isSameRepo,
      type: 'array',
    };
  }

  async refresh(): Promise<CustomRepo[] | null> {
    const { custom } = await readOhMyZsh();
    return listCustomRepos(custom, this.kind);
  }

  async addItem(item: CustomRepo, _plan: Plan<OhMyZshConfig>): Promise<void> {
    const $ = getPty();
    const { custom } = await readOhMyZsh();
    const dir = path.join(custom, this.kind, item.name);

    // A changed URL is planned as an add of the new repository, then a remove of the old one: clone over it here, and
    // removeItem leaves the folder alone because its origin is no longer the old URL.
    const current = await originUrl(dir);
    if (current && normalizeGitUrl(current) === normalizeGitUrl(item.url)) {
      return this.enable(item);
    }

    await fs.rm(dir, { force: true, recursive: true });
    await fs.mkdir(path.dirname(dir), { recursive: true });
    await $.spawn(`git clone --depth=1 '${escapeSingleQuoted(item.url)}' '${escapeSingleQuoted(dir)}'`);

    await this.enable(item);
  }

  async removeItem(item: CustomRepo, _plan: Plan<OhMyZshConfig>): Promise<void> {
    const { custom } = await readOhMyZsh();
    const dir = path.join(custom, this.kind, item.name);

    const current = await originUrl(dir);
    if (!current || normalizeGitUrl(current) !== normalizeGitUrl(item.url)) {
      return;
    }

    await fs.rm(dir, { force: true, recursive: true });
    if (this.kind === 'plugins') {
      await editZshrc((content) => removePlugin(content, item.name));
    }
  }

  private async enable(item: CustomRepo): Promise<void> {
    if (this.kind === 'plugins') {
      await editZshrc((content) => addPlugin(content, item.name));
    }
  }
}
