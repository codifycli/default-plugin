import { describeResources } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { NodeResource } from './node.js';

describe('node', () => {
  it('is a virtual resource that resolves to nvm, fnm or mise', () => {
    const [{ definition }] = describeResources('default', [new NodeResource()]);
    expect(definition).toMatchObject({
      type: 'node',
      virtual: true,
      providers: ['nvm', 'fnm', 'mise-tool'],
      import: { disabled: true },
    });
  });

  it('installs with nvm when nothing is installed, and with mise only when it is declared', () => {
    const resource = new NodeResource();
    expect(resource.defaultProvider()).toBe('nvm');

    const mise = resource.runtimeProviders().find((p) => p.type === 'mise-tool')!;
    expect(mise.onlyWhenDeclared).toBe(true);
    expect(['22', '22.12.0', 'lts', 'latest'].map((v) => mise.accepts!(v))).toEqual([true, true, true, true]);
    expect(['>=22.12', '^20', 'current'].map((v) => mise.accepts!(v))).toEqual([false, false, false]);
  });

  it('keeps the default of a declared nvm or fnm', () => {
    const providers = new NodeResource().runtimeProviders();
    expect(providers.map((p) => [p.type, p.versions, p.default])).toEqual([
      ['nvm', 'nodeVersions', 'global'],
      ['fnm', 'nodeVersions', 'defaultVersion'],
      ['mise-tool', 'versions', undefined],
    ]);
  });
});
