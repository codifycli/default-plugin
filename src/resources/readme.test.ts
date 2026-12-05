import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const RESOURCES_DIR = import.meta.dirname;

/** Files that declare a resource (`getSettings()` returning an `id`), relative to src/resources */
function resourceDeclarations(dir = RESOURCES_DIR): Array<{ file: string; id: string }> {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === 'completions' ? [] : resourceDeclarations(full);
    }

    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts')) {
      return [];
    }

    const source = fs.readFileSync(full, 'utf8');
    const settingsAt = source.indexOf('getSettings()');
    const id = settingsAt === -1 ? undefined : source.slice(settingsAt).match(/^\s+id: '([\w-]+)',/m)?.[1];
    return id ? [{ file: path.relative(RESOURCES_DIR, full), id }] : [];
  });
}

describe('Resource READMEs', () => {
  const declarations = resourceDeclarations();

  it('finds the resources', () => {
    expect(declarations.length).toBeGreaterThan(50);
  });

  it.each(declarations)('$id has a README.md titled with its type next to $file', ({ file, id }) => {
    const readmePath = path.join(RESOURCES_DIR, path.dirname(file), 'README.md');
    expect(fs.existsSync(readmePath), `${readmePath} is missing`).toBe(true);
    expect(fs.readFileSync(readmePath, 'utf8').split('\n')[0]).toBe(`# ${id}`);
  });

  it('declares one resource per folder', () => {
    const byDir = Map.groupBy(declarations, ({ file }) => path.dirname(file));
    const shared = [...byDir].filter(([, items]) => items.length > 1).map(([dir, items]) => `${dir}: ${items.map((i) => i.id).join(', ')}`);
    expect(shared).toEqual([]);
  });

  it('has no README without a resource', () => {
    const readmes = fs.readdirSync(RESOURCES_DIR, { recursive: true, encoding: 'utf8' })
      .filter((f) => path.basename(f) === 'README.md')
      .map((f) => path.dirname(f));
    const dirs = new Set(declarations.map(({ file }) => path.dirname(file)));
    expect(readmes.filter((dir) => !dirs.has(dir))).toEqual([]);
  });
});
