import { ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { createResources } from '../plugin-resources.js';
import { CATEGORY_NAMES, loadGroups, symmetricAlternatives } from './groups.js';
import { RESOURCES_DIR, resourceDeclarations } from './resource-declarations.js';

describe('Registry metadata', () => {
  const settings = createResources().map((resource) => resource.getSettings())
    .map(({ id, registry }) => ({ id, ...registry }));
  const types = new Set(settings.map(({ id }) => id));

  it('registers every declared resource', () => {
    expect([...types].sort()).toEqual(resourceDeclarations().map(({ id }) => id).sort());
  });

  it.each(settings)('$id has a category and lowercase keywords', ({ category, id, keywords }) => {
    expect(Object.values(ResourceCategory), id).toContain(category);
    expect(keywords?.length, `${id} needs keywords`).toBeGreaterThan(0);
    for (const keyword of keywords ?? []) {
      expect(keyword, id).toMatch(/^[\d#+a-z-]+$/);
    }
  });

  it.each(settings)('$id has a valid homepage and known alternatives', ({ alternatives, homepage, id }) => {
    if (homepage) {
      expect(homepage, id).toMatch(/^https:\/\/\S+$/);
    }

    for (const alternative of alternatives ?? []) {
      expect(types, `${id} lists an unknown alternative: ${alternative}`).toContain(alternative);
      expect(alternative, id).not.toBe(id);
    }
  });

  it('names every category', () => {
    expect(Object.keys(CATEGORY_NAMES).sort()).toEqual(Object.values(ResourceCategory).sort());
  });

  it('shows alternatives on both sides', () => {
    expect(symmetricAlternatives({ nvm: ['fnm', 'asdf'], fnm: ['asdf'] })).toEqual({
      asdf: ['fnm', 'nvm'],
      fnm: ['asdf', 'nvm'],
      nvm: ['asdf', 'fnm'],
    });
  });
});

describe('Resource groups', () => {
  const groups = loadGroups();
  const declarations = resourceDeclarations();

  it('finds the groups', () => {
    expect(groups.length).toBeGreaterThan(10);
  });

  it('uses unique ids', () => {
    const ids = groups.map(({ id }) => id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it.each(groups)('$id lists exactly the resources in $folder', ({ folder, resources }) => {
    const inFolder = declarations
      .filter(({ file }) => file.startsWith(folder + path.sep))
      .map(({ id }) => id);
    expect([...resources].sort()).toEqual(inFolder.sort());
  });

  it('does not nest groups', () => {
    const folders = groups.map(({ folder }) => folder);
    const nested = folders.filter((folder) => folders.some((other) => other !== folder && folder.startsWith(other + path.sep)));
    expect(nested).toEqual([]);
  });

  it.each(groups)('$id is written without dashes', ({ description, howItFits, id }) => {
    expect(description, id).not.toMatch(/[–—]| - /);
    expect(howItFits, id).not.toMatch(/[–—]| - /);
  });

  it.each(groups)('$id is linked from the READMEs of its members', ({ folder, id, resources }) => {
    for (const declaration of declarations.filter((d) => resources.includes(d.id))) {
      const readme = fs.readFileSync(path.join(RESOURCES_DIR, path.dirname(declaration.file), 'README.md'), 'utf8');
      expect(readme, `${declaration.id} (${folder})`).toContain(`https://codifycli.com/resources/groups/${id})`);
    }
  });
});
