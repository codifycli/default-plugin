import { describe, expect, it } from 'vitest';

import { isJavaTool, jdkLinkName } from './java-home.js';

describe('java-home', () => {
  it('names the link after the version', () => {
    expect(jdkLinkName('temurin-21')).toBe('mise-temurin-21.jdk');
    expect(jdkLinkName('21.0.5+11')).toBe('mise-21.0.5-11.jdk');
  });

  it('only links Java', () => {
    expect(isJavaTool('java')).toBe(true);
    expect(isJavaTool('core:java')).toBe(true);
    expect(isJavaTool('node')).toBe(false);
  });
});
