import fs from 'node:fs/promises';

import { OhMyZshLines, ohMyZshDirs, parseZshrc, zshrcPath } from './zshrc.js';

/** Reads ~/.zshrc (empty when it doesn't exist) */
export async function readZshrc(): Promise<string> {
  try {
    return await fs.readFile(zshrcPath(), 'utf8');
  } catch {
    return '';
  }
}

/** Reads ~/.zshrc, applies `edit` and writes it back when it changed */
export async function editZshrc(edit: (content: string) => string): Promise<void> {
  const content = await readZshrc();
  const updated = edit(content);
  if (updated !== content) {
    await fs.writeFile(zshrcPath(), updated, 'utf8');
  }
}

export async function readOhMyZsh(): Promise<{ custom: string; lines: OhMyZshLines; zsh: string }> {
  const lines = parseZshrc(await readZshrc());
  return { ...ohMyZshDirs(lines), lines };
}
