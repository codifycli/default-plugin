import { z } from '@codifycli/plugin-core';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { readTypedIni, setIniValues } from '../ini.js';
import { WSLCONFIG_TABLE, schema, wslConfigPath } from './wsl-config.js';

type ObjectSchema = { properties: Record<string, { properties: Record<string, { type?: string }> }> };

describe('wsl-config', () => {
  it('has a type for every key of the schema', () => {
    const { properties } = z.toJSONSchema(schema) as unknown as ObjectSchema;
    for (const [section, { properties: keys }] of Object.entries(properties)) {
      expect(Object.keys(WSLCONFIG_TABLE[section]).sort(), section).toEqual(Object.keys(keys).sort());
      for (const [key, { type }] of Object.entries(keys)) {
        expect(WSLCONFIG_TABLE[section][key], `${section}.${key}`).toBe(type === 'integer' ? 'number' : type);
      }
    }
  });

  it('is in the home folder', () => {
    expect(wslConfigPath('C:\\Users\\dev')).toBe(path.join('C:\\Users\\dev', '.wslconfig'));
  });

  it('validates sizes', () => {
    expect(schema.safeParse({ wsl2: { memory: '8GB', swap: '0' } }).success).toBe(true);
    expect(schema.safeParse({ wsl2: { memory: '8 GB' } }).success).toBe(false);
    expect(schema.safeParse({ wsl2: { networkingMode: 'bridged' } }).success).toBe(false);
  });

  it('keeps the keys it does not manage', () => {
    const file = '[wsl2]\nkernel=C:\\\\temp\\\\myKernel\nmemory=4GB\r\n';
    const updated = setIniValues(file, 'wsl2', { memory: '8GB', networkingMode: 'mirrored' });
    expect(updated).toContain('kernel=C:\\\\temp\\\\myKernel');
    expect(readTypedIni(updated, WSLCONFIG_TABLE)).toEqual({ wsl2: { memory: '8GB', networkingMode: 'mirrored' } });
  });
});
