import { describe, expect, it } from 'vitest';

import { diffRemotes, findConanInstaller, parseConanRemotes } from './conan-utils.js';

describe('conan utils', () => {
  it('parses conan remote list', () => {
    const output = `WARN: something\n[\n  {\n    "name": "conancenter",\n    "url": "https://center2.conan.io",\n    "verify_ssl": true,\n    "enabled": true\n  }\n]\n`;
    expect(parseConanRemotes(output)).toEqual([{ name: 'conancenter', url: 'https://center2.conan.io' }]);
    expect(parseConanRemotes('[]')).toEqual([]);
    expect(parseConanRemotes('not json')).toEqual([]);
  });

  it('diffs remotes by name and url', () => {
    const center = { name: 'conancenter', url: 'https://center2.conan.io' };
    const company = { name: 'company', url: 'https://conan.example.com' };

    expect(diffRemotes([center, company], [center])).toEqual({ add: [company], remove: [] });
    expect(diffRemotes([{ ...company, url: 'https://new.example.com' }], [company])).toEqual({
      add: [{ ...company, url: 'https://new.example.com' }],
      remove: [],
    });
    expect(diffRemotes([center], [center, company])).toEqual({ add: [], remove: [company] });
  });

  it('finds how conan was installed', () => {
    expect(findConanInstaller('conan v2.9.1\n- conan\n', '')).toBe('uv');
    expect(findConanInstaller('ruff v0.6.0\n', 'conan 2.9.1\n')).toBe('pipx');
    expect(findConanInstaller('conan-package-tools v1\n', '')).toBeUndefined();
    expect(findConanInstaller('', '')).toBeUndefined();
  });
});
