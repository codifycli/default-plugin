import { describe, expect, it } from 'vitest';

import { invalidSuggestions, isLeftoverCompletion, schemaAtPath, takesSuggestions } from './completion-schema.js';
import { stableReleases } from './mise-versions.js';
import { isoAddresses } from './os-images.js';
import { packageNames } from './rpm-packages.js';

describe('stableReleases', () => {
  it('keeps release numbers, newest first', () => {
    expect(stableReleases('1.16.0\n1.17.3-otp-27\n1.18.0-rc.1\n1.18.0\nmain\n')).toEqual(['1.18.0', '1.16.0']);
  });
});

describe('packageNames', () => {
  it('reads the package names, not the names of what they contain', () => {
    const xml = '<package type="rpm">\n  <name>git</name>\n  <format><rpm:entry name="perl"/></format>\n</package>\n<package>\n  <name>vim-enhanced</name>\n</package>\n<package>\n  <name>git</name>\n</package>';
    expect(packageNames(xml)).toEqual(['git', 'vim-enhanced']);
  });
});

describe('isoAddresses', () => {
  const folder = 'https://releases.ubuntu.com/24.04/';

  it('keeps the newest point release of each ISO', () => {
    const html = ['24.04.3-live-server', '24.04.4-live-server', '24.04.4-desktop']
      .map((name) => `<a href="ubuntu-${name}-amd64.iso">x</a>`).join('');
    expect(isoAddresses(folder, html, 'amd64').sort()).toEqual([
      `${folder}ubuntu-24.04.4-desktop-amd64.iso`, `${folder}ubuntu-24.04.4-live-server-amd64.iso`,
    ]);
  });

  it('leaves out the other architecture', () => {
    expect(isoAddresses(folder, '<a href="ubuntu-24.04.4-live-server-arm64.iso">', 'amd64')).toEqual([]);
  });
});

describe('isLeftoverCompletion', () => {
  const before = { properties: { install: { type: 'string' } } };
  const after = { properties: { globalInstall: { type: 'string' } } };

  it('removes the list of a parameter that is gone from the release too', () => {
    expect(isLeftoverCompletion('$.install', after, after)).toBe(true);
  });

  it('keeps the list while the released resource still has the old name', () => {
    expect(isLeftoverCompletion('$.install', after, before)).toBe(false);
  });

  it('removes the list of a parameter whose script was deleted', () => {
    expect(isLeftoverCompletion('$.install', before, before)).toBe(true);
  });
});

describe('completion schemas', () => {
  const schema = {
    properties: {
      count: { type: 'number' },
      servers: { items: { anyOf: [{ properties: { url: { type: 'string' } } }] }, type: 'array' },
      tools: { items: { pattern: '^[a-z]+$', type: 'string' }, type: 'array' },
      users: { items: { properties: { name: { type: 'string' } }, type: 'object' }, type: 'array' },
    },
  };

  it('finds nested fields, but not the ones in a union', () => {
    expect(schemaAtPath(schema, '$.users[*].name')).toEqual({ type: 'string' });
    expect(schemaAtPath(schema, '$.servers[*].url')).toBeNull();
    expect(schemaAtPath(schema, '$.missing')).toBeNull();
  });

  it('only takes suggestions for text and lists of text', () => {
    expect(takesSuggestions(schemaAtPath(schema, '$.tools')!)).toBe(true);
    expect(takesSuggestions(schemaAtPath(schema, '$.count')!)).toBe(false);
  });

  it('finds the values that break the pattern', () => {
    expect(invalidSuggestions(schemaAtPath(schema, '$.tools')!, ['git', 'Git'])).toEqual(['Git']);
  });
});
