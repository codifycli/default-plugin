import { afterEach, describe, expect, it, vi } from 'vitest';

let isMacOS = false;
vi.mock('@codifycli/plugin-core', async (importOriginal) => {
  const original = await importOriginal<typeof import('@codifycli/plugin-core')>();
  return { ...original, Utils: { ...original.Utils, isMacOS: () => isMacOS } };
});

const { SshConfigHostsParameter, findHostBlockIndex, hostObjectToString, parseHostObject } = await import('./ssh-config-hosts-parameter.js');

describe('UseKeychain', () => {
  const to = (hosts: object[]) => (new SshConfigHostsParameter().getSettings().transformation as { to: (h: object[]) => object[] }).to(hosts);

  afterEach(() => {
    isMacOS = false;
  });

  it('is left out on Linux, so it is never written and an existing line is planned away', () => {
    expect(to([{ Host: '*', IgnoreUnknown: 'UseKeychain', UseKeychain: true, AddKeysToAgent: true }]))
      .toEqual([{ Host: '*', IgnoreUnknown: 'UseKeychain', AddKeysToAgent: 'yes' }]);
    expect(to([{ Host: '*', usekeychain: 'yes' }])).toEqual([{ Host: '*' }]);
  });

  it('is kept on macOS', () => {
    isMacOS = true;
    expect(to([{ Host: '*', UseKeychain: true }])).toEqual([{ Host: '*', UseKeychain: 'yes' }]);
  });
});

describe('hostObjectToString', () => {
  it('writes IgnoreUnknown right after the Host line, whatever order the config lists it in', () => {
    expect(hostObjectToString({ Host: '*', AddKeysToAgent: 'yes' as never, UseKeychain: 'yes' as never, IdentityFile: '~/.ssh/id_ed25519', IgnoreUnknown: 'UseKeychain' }))
      .toBe('Host *\n  IgnoreUnknown UseKeychain\n  AddKeysToAgent yes\n  UseKeychain yes\n  IdentityFile ~/.ssh/id_ed25519');
  });

  it('writes Match blocks and skips unset options', () => {
    expect(hostObjectToString({ Match: 'host x', User: 'me', Port: undefined })).toBe('Match host x\n  User me');
  });
});

describe('parseHostObject', () => {
  it('reads the options of a block', () => {
    expect(parseHostObject('Host *\n  IgnoreUnknown UseKeychain\n  UseKeychain yes\n'))
      .toEqual({ Host: '*', IgnoreUnknown: 'UseKeychain', UseKeychain: 'yes' });
  });

  // ssh only skips the options listed in IgnoreUnknown when they come after it, so the plan rewrites the block
  it('leaves out an IgnoreUnknown that comes after an option it names', () => {
    expect(parseHostObject('Host *\n  AddKeysToAgent yes\n  UseKeychain yes\n  IgnoreUnknown UseKeychain\n'))
      .toEqual({ Host: '*', AddKeysToAgent: 'yes', UseKeychain: 'yes' });
    expect(parseHostObject('Host *\n  usekeychain yes\n  IgnoreUnknown AddKeysToAgent,UseKeychain\n'))
      .toEqual({ Host: '*', usekeychain: 'yes' });
  });

  it('keeps an IgnoreUnknown after other options', () => {
    expect(parseHostObject('Host *\n  User me\n  IgnoreUnknown UseKeychain\n'))
      .toEqual({ Host: '*', User: 'me', IgnoreUnknown: 'UseKeychain' });
  });
});

describe('findHostBlockIndex', () => {
  const blocks = ['Host github.com\n  User git\n\n', 'Host *\n  UseKeychain yes\n\n', 'Match host x\n  User me\n'];

  it('finds a Host * block (a pattern, not a regex)', () => {
    expect(findHostBlockIndex(blocks, { Host: '*' })).toBe(1);
  });

  it('matches the whole host and Match blocks', () => {
    expect(findHostBlockIndex(blocks, { Host: 'github.com' })).toBe(0);
    expect(findHostBlockIndex(blocks, { Host: 'github' })).toBe(-1);
    expect(findHostBlockIndex(blocks, { Match: 'host x' })).toBe(2);
  });
});
