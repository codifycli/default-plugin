import { describe, expect, it } from 'vitest';

import { CATEGORIES, GROUPS, RESOURCE_CATALOG } from './catalog.js';
import { resourceDeclarations } from './resource-declarations.js';

describe('Resource catalog', () => {
  const types = resourceDeclarations().map(({ id }) => id);

  it('has a category for every resource', () => {
    expect(types.filter((type) => !RESOURCE_CATALOG[type])).toEqual([]);
  });

  it('only lists resources that exist', () => {
    expect(Object.keys(RESOURCE_CATALOG).filter((type) => !types.includes(type))).toEqual([]);
  });

  it('uses known categories and lowercase keywords', () => {
    for (const [type, { category, keywords }] of Object.entries(RESOURCE_CATALOG)) {
      expect(Object.keys(CATEGORIES), type).toContain(category);
      expect(keywords.length, type).toBeGreaterThan(0);
      for (const keyword of keywords) {
        expect(keyword, type).toMatch(/^[\d#+a-z-]+$/);
      }
    }
  });

  it('builds groups out of existing resources, each in one group at most', () => {
    const members = Object.values(GROUPS).flatMap((group) => group.resources);
    expect(members.filter((type) => !types.includes(type))).toEqual([]);
    expect(members.filter((type, i) => members.indexOf(type) !== i)).toEqual([]);
    for (const [id, group] of Object.entries(GROUPS)) {
      expect(id).toMatch(/^[a-z-]+$/);
      expect(group.resources.length, id).toBeGreaterThan(1);
      expect(group.description, id).not.toMatch(/[–—]/);
    }
  });
});
