import { describe, expect, it } from 'vitest';

import {
  formatIniValue,
  isEmptyIni,
  isSameIniSection,
  readIni,
  readTypedIni,
  removeIniKeys,
  setIniValues,
} from './ini.js';

const FILE = [
  '# Settings for WSL',
  '[wsl2]',
  'memory=8GB # half of the machine',
  'processors = 4',
  '',
  '[experimental]',
  'sparseVhd=true',
  '',
].join('\n');

describe('readIni', () => {
  it('reads sections and keys, without comments and quotes', () => {
    expect(readIni(FILE)).toEqual({
      experimental: { sparseVhd: 'true' },
      wsl2: { memory: '8GB', processors: '4' },
    });

    expect(readIni('[automount]\noptions = "metadata,uid=1000 # kept"\n')).toEqual({
      automount: { options: 'metadata,uid=1000 # kept' },
    });
  });

  it('ignores keys before the first section and lets later lines win', () => {
    expect(readIni('stray=1\n[boot]\nsystemd=false\n[Boot]\nsystemd=true\n')).toEqual({ boot: { systemd: 'true' } });
  });

  it('reads an empty file', () => {
    expect(readIni('')).toEqual({});
  });
});

describe('readTypedIni', () => {
  it('reads the keys of the table with their types, matching without case', () => {
    const table = { experimental: { sparseVhd: 'boolean' as const }, wsl2: { memory: 'string' as const, processors: 'number' as const, swap: 'string' as const } };
    expect(readTypedIni('[WSL2]\nMemory=8GB\nprocessors=4\n[experimental]\nsparsevhd=TRUE\n', table)).toEqual({
      experimental: { sparseVhd: true },
      wsl2: { memory: '8GB', processors: 4 },
    });
  });

  it('keeps values of the wrong type as text', () => {
    expect(readTypedIni('[boot]\nsystemd=yes\n', { boot: { systemd: 'boolean' } })).toEqual({ boot: { systemd: 'yes' } });
  });
});

describe('setIniValues', () => {
  it('changes a value in place, keeping the spacing and the comment', () => {
    expect(setIniValues(FILE, 'wsl2', { memory: '16GB', processors: 8 })).toBe(FILE
      .replace('memory=8GB # half', 'memory=16GB # half')
      .replace('processors = 4', 'processors = 8'));
  });

  it('adds a key after the last key of its section', () => {
    expect(setIniValues(FILE, 'wsl2', { swap: '0' })).toBe([
      '# Settings for WSL',
      '[wsl2]',
      'memory=8GB # half of the machine',
      'processors = 4',
      'swap=0',
      '',
      '[experimental]',
      'sparseVhd=true',
      '',
    ].join('\n'));
  });

  it('adds a missing section at the end', () => {
    expect(setIniValues(FILE, 'boot', { systemd: true })).toBe(`${FILE.trimEnd()}\n\n[boot]\nsystemd=true\n`);
    expect(setIniValues('', 'boot', { systemd: true })).toBe('[boot]\nsystemd=true\n');
  });

  it('keeps Windows line endings', () => {
    expect(setIniValues('[wsl2]\r\nmemory=8GB\r\n', 'wsl2', { processors: 2 })).toBe('[wsl2]\r\nmemory=8GB\r\nprocessors=2\r\n');
  });

  it('quotes text with spaces or commas', () => {
    expect(setIniValues('', 'boot', { command: 'service docker start' })).toBe('[boot]\ncommand="service docker start"\n');
  });
});

describe('removeIniKeys', () => {
  it('removes keys and keeps the rest', () => {
    expect(removeIniKeys(FILE, 'wsl2', ['processors'])).toBe(FILE.replace('processors = 4\n', ''));
  });

  it('removes a section left empty', () => {
    expect(removeIniKeys(FILE, 'experimental', ['sparseVhd'])).toBe([
      '# Settings for WSL',
      '[wsl2]',
      'memory=8GB # half of the machine',
      'processors = 4',
      '',
    ].join('\n'));
  });

  it('keeps a section that still has comments', () => {
    expect(removeIniKeys('[boot]\n# my comment\nsystemd=true\n', 'boot', ['systemd'])).toBe('[boot]\n# my comment\n');
  });

  it('changes nothing when the key is not there', () => {
    expect(removeIniKeys(FILE, 'boot', ['systemd'])).toBe(FILE);
  });
});

describe('helpers', () => {
  it('formats values', () => {
    expect(formatIniValue(true)).toBe('true');
    expect(formatIniValue(4)).toBe('4');
    expect(formatIniValue('8GB')).toBe('8GB');
    expect(formatIniValue('metadata,uid=1000')).toBe('"metadata,uid=1000"');
  });

  it('knows an empty file', () => {
    expect(isEmptyIni('')).toBe(true);
    expect(isEmptyIni('# only a comment\n\n')).toBe(true);
    expect(isEmptyIni('[wsl2]\n')).toBe(false);
  });

  it('compares sections on the declared keys, text without case', () => {
    expect(isSameIniSection({ memory: '8gb' }, { memory: '8GB', processors: 4 })).toBe(true);
    expect(isSameIniSection({ memory: '8GB', processors: 2 }, { memory: '8GB', processors: 4 })).toBe(false);
    expect(isSameIniSection({ sparseVhd: true }, { sparseVhd: 'true' })).toBe(false);
  });
});
