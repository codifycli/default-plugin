import { describeResources } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { parsePythonVersion, PythonResource, schema } from './python.js';

describe('python', () => {
  it('is a virtual resource that resolves to uv, pyenv or mise', () => {
    const [{ definition }] = describeResources('default', [new PythonResource()]);
    expect(definition).toMatchObject({ type: 'python', virtual: true, providers: ['uv', 'pyenv', 'mise-tool'] });
    expect(new PythonResource().defaultProvider()).toBe('uv');
  });

  it('installs with uv what it can take, and leaves ranges and latest to pyenv', () => {
    const [uv, pyenv, mise] = new PythonResource().runtimeProviders();
    expect(['3.13', '3.12.8', 'current'].map((v) => uv.accepts!(v, {}))).toEqual([true, true, true]);
    expect(['>=3.12', 'latest'].map((v) => uv.accepts!(v, {}))).toEqual([false, false]);
    // "3" is any Python 3 for uv, its newest when there is none
    expect(uv.version!({})).toBe('3');
    expect(uv.version!({ version: '3.13' })).toBe('3.13');
    expect(uv.default).toBeUndefined();
    expect(pyenv.default).toBe('global');
    expect(mise.onlyWhenDeclared).toBe(true);
  });

  it('refuses lts', () => {
    expect(schema.safeParse({ version: 'lts' }).success).toBe(false);
    expect(schema.safeParse({ version: 'latest' }).success).toBe(true);
  });

  it('reads python3 --version', () => {
    expect(parsePythonVersion('Python 3.12.3')).toBe('3.12.3');
    expect(parsePythonVersion('Python 3.14.0rc1')).toBe('3.14.0');
    expect(parsePythonVersion('command not found')).toBeNull();
  });
});
