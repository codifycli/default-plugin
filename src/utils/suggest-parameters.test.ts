import { describe, expect, it } from 'vitest';

import { createResources } from '../plugin-resources.js';
import { suggestParameters } from './suggest-parameters.js';

const resources = new Map(createResources().map((r) => [r.getSettings().id, r]));

function of(type: string): string[] {
  const resource = resources.get(type);
  if (!resource) throw new Error(`No resource ${type}`);
  return suggestParameters(resource);
}

describe('suggestParameters', () => {
  it('lists folder and file parameters', () => {
    expect(of('git-repository')).toContain('directory');
  });

  it('lists version lists and the default version (stateful parameters)', () => {
    expect(of('nvm')).toEqual(expect.arrayContaining(['nodeVersions', 'global']));
  });

  it('leaves out plain text parameters', () => {
    expect(of('alias')).toEqual([]);
  });
});
