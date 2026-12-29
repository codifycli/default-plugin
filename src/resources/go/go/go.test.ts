import { describeResources } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { GoResource, parseGoVersion } from './go.js';

describe('go', () => {
  it('is a virtual resource that resolves to goenv or mise', () => {
    const [{ definition }] = describeResources('default', [new GoResource()]);
    expect(definition).toMatchObject({ type: 'go', virtual: true, providers: ['goenv', 'mise-tool'] });
    expect(new GoResource().defaultProvider()).toBe('goenv');
  });

  it('reads go version', () => {
    expect(parseGoVersion('go version go1.23.4 darwin/arm64')).toBe('1.23.4');
    expect(parseGoVersion('go version go1.22 linux/amd64')).toBe('1.22');
  });
});
