import { describeResources } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { parseRubyVersion, RubyResource } from './ruby.js';

describe('ruby', () => {
  it('is a virtual resource that resolves to rbenv or mise', () => {
    const [{ definition }] = describeResources('default', [new RubyResource()]);
    expect(definition).toMatchObject({ type: 'ruby', virtual: true, providers: ['rbenv', 'mise-tool'] });
    expect(new RubyResource().defaultProvider()).toBe('rbenv');
  });

  it('reads ruby --version', () => {
    expect(parseRubyVersion('ruby 3.3.6 (2024-11-05 revision 75015d4c1f) [arm64-darwin24]')).toBe('3.3.6');
    expect(parseRubyVersion('ruby 2.6.10p210 (2022-04-12 revision 67958) [universal.arm64e-darwin24]')).toBe('2.6.10');
  });
});
