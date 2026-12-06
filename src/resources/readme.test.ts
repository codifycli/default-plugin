import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadGroups } from './groups.js';
import { RESOURCES_DIR, resourceDeclarations } from './resource-declarations.js';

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

describe('README links', () => {
  const declarations = resourceDeclarations();
  const types = new Set(declarations.map(({ id }) => id));
  const groupIds = loadGroups().map(({ id }) => id);

  it.each(declarations)('$id links to other resources with absolute URLs', ({ file, id }) => {
    const readme = fs.readFileSync(path.join(RESOURCES_DIR, path.dirname(file), 'README.md'), 'utf8');
    const links = [...readme.matchAll(/\[[^\]]*]\(([^\s)]+)\)/g)].map((m) => m[1]);

    expect(links.filter((link) => !/^https?:\/\//.test(link)), `${id}: use https://codifycli.com/resources/<type>`).toEqual([]);

    for (const link of links) {
      const resource = link.match(/^https:\/\/codifycli\.com\/resources\/([\w-]+)$/)?.[1];
      if (resource) {
        expect(types, `${id} links to an unknown resource: ${link}`).toContain(resource);
      }

      const group = link.match(/^https:\/\/codifycli\.com\/resources\/groups\/([\w-]+)$/)?.[1];
      if (group) {
        expect(groupIds, `${id} links to an unknown group: ${link}`).toContain(group);
      }
    }
  });

  it.each(declarations)('$id has no em or en dashes', ({ file }) => {
    const readme = fs.readFileSync(path.join(RESOURCES_DIR, path.dirname(file), 'README.md'), 'utf8');
    expect(readme).not.toMatch(/[–—]/);
  });
});
