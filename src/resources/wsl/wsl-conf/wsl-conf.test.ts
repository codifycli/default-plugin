import { z } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { readTypedIni, setIniValues } from '../ini.js';
import { WSLCONF_TABLE, schema } from './wsl-conf.js';
import { isWslFrom, wslConfApplyNote } from './wsl-detect.js';

type ObjectSchema = { properties: Record<string, { properties: Record<string, { type?: string }> }> };

describe('wsl-conf', () => {
  it('has a type for every key of the schema', () => {
    const { properties } = z.toJSONSchema(schema) as unknown as ObjectSchema;
    for (const [section, { properties: keys }] of Object.entries(properties)) {
      expect(Object.keys(WSLCONF_TABLE[section]).sort(), section).toEqual(Object.keys(keys).sort());
      for (const [key, { type }] of Object.entries(keys)) {
        expect(WSLCONF_TABLE[section][key], `${section}.${key}`).toBe(type === 'integer' ? 'number' : type);
      }
    }
  });

  it('reads a typical /etc/wsl.conf', () => {
    const file = '[boot]\nsystemd=true\n\n[automount]\nroot = /\noptions = "metadata,umask=22"\n\n[user]\ndefault=dev\n';
    expect(readTypedIni(file, WSLCONF_TABLE)).toEqual({
      automount: { options: 'metadata,umask=22', root: '/' },
      boot: { systemd: true },
      user: { default: 'dev' },
    });
  });

  it('writes a boot command quoted', () => {
    expect(setIniValues('[boot]\nsystemd=true\n', 'boot', { command: 'service docker start' }))
      .toBe('[boot]\nsystemd=true\ncommand="service docker start"\n');
  });

  it('detects WSL', () => {
    expect(isWslFrom({ distroName: 'Ubuntu', hasInterop: false })).toBe(true);
    expect(isWslFrom({ hasInterop: true })).toBe(true);
    expect(isWslFrom({ hasInterop: false, kernelRelease: '6.6.87.2-microsoft-standard-WSL2\n' })).toBe(true);
    expect(isWslFrom({ hasInterop: false, kernelRelease: '4.4.0-19041-Microsoft' })).toBe(true);
    expect(isWslFrom({ hasInterop: false, kernelRelease: '6.8.0-49-generic' })).toBe(false);
  });

  it('tells how to restart the distro', () => {
    expect(wslConfApplyNote('Ubuntu')).toContain('wsl --terminate Ubuntu');
    expect(wslConfApplyNote()).toContain('wsl --terminate <distro>');
  });
});
