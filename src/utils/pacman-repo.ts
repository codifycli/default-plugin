import { getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArgs } from './shell-escape.js';

export const PACMAN_CONF = '/etc/pacman.conf';

/** The lines of a `[name]` repository section of pacman.conf, from its header to the next section. */
function findSection(lines: string[], name: string): { end: number; start: number } | undefined {
  const start = lines.findIndex((l) => l.trim() === `[${name}]`);
  if (start === -1) {
    return undefined;
  }

  let end = start + 1;
  while (end < lines.length && !lines[end].trim().startsWith('[')) {
    end++;
  }

  return { end, start };
}

export function hasPacmanRepo(conf: string, name: string): boolean {
  return findSection(conf.split('\n'), name) !== undefined;
}

/** Appends a repository section (`[name]` and `Server = url`) to pacman.conf. Unchanged when the section exists. */
export function addPacmanRepo(conf: string, name: string, server: string): string {
  if (hasPacmanRepo(conf, name)) {
    return conf;
  }

  const base = conf.endsWith('\n') ? conf : `${conf}\n`;
  return `${base}\n[${name}]\nServer = ${server}\n`;
}

/** Removes a repository section from pacman.conf, with the blank lines that separated it from the previous one. */
export function removePacmanRepo(conf: string, name: string): string {
  const lines = conf.split('\n');
  const section = findSection(lines, name);
  if (!section) {
    return conf;
  }

  let { start } = section;
  while (start > 0 && lines[start - 1].trim() === '') {
    start--;
  }

  // The last section: keep the file's final line break
  if (section.end === lines.length) {
    return `${lines.slice(0, start).join('\n')}\n`;
  }

  // Keep the blank lines in front of the next section
  let { end } = section;
  while (end > section.start + 1 && lines[end - 1].trim() === '') {
    end--;
  }

  return [...lines.slice(0, start), ...lines.slice(end)].join('\n');
}

/** Rewrites /etc/pacman.conf (owned by root) with `edit`. Nothing is written when the contents don't change. */
export async function updatePacmanConf(edit: (conf: string) => string): Promise<void> {
  const current = await fs.readFile(PACMAN_CONF, 'utf8');
  const updated = edit(current);
  if (updated === current) {
    return;
  }

  const $ = getPty();
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-pacman-'));
  const tmp = path.join(tmpDir, 'pacman.conf');
  try {
    await fs.writeFile(tmp, updated, 'utf8');
    await $.spawn(`install -m 644 ${shellArgs([tmp, PACMAN_CONF])}`, { requiresRoot: true });
  } finally {
    await fs.rm(tmpDir, { force: true, recursive: true });
  }
}
