import { describe, expect, it } from 'vitest';

import { addVault, obsidianConfigFile, obsidianDebUrl, parseObsidianJson, registeredVaults, removeVault } from './obsidian-utils.js';

describe('obsidianConfigFile', () => {
  it('is in Application Support on macOS and in the config folder on Linux', () => {
    expect(obsidianConfigFile('darwin', '/Users/ada')).toBe('/Users/ada/Library/Application Support/obsidian/obsidian.json');
    expect(obsidianConfigFile('linux', '/home/ada')).toBe('/home/ada/.config/obsidian/obsidian.json');
    expect(obsidianConfigFile('linux', '/home/ada', '/home/ada/.xdg')).toBe('/home/ada/.xdg/obsidian/obsidian.json');
  });
});

describe('parseObsidianJson', () => {
  it('reads the file and treats a missing or broken one as empty', () => {
    expect(parseObsidianJson('{"vaults":{}}')).toEqual({ vaults: {} });
    expect(parseObsidianJson(undefined)).toEqual({});
    expect(parseObsidianJson('not json')).toEqual({});
    expect(parseObsidianJson('[1]')).toEqual({});
  });
});

describe('vaults', () => {
  const file = parseObsidianJson(JSON.stringify({
    frame: 'hidden',
    vaults: { a1: { open: true, path: '/home/ada/Notes', ts: 1 }, b2: { path: '/home/ada/Work', ts: 2 } },
  }));

  it('lists the registered folders', () => {
    expect(registeredVaults(file)).toEqual(['/home/ada/Notes', '/home/ada/Work']);
    expect(registeredVaults({})).toEqual([]);
  });

  it('adds a vault, keeps the other keys and opens it only when none is open', () => {
    const added = addVault(file, '/home/ada/Journal', 'c3', 5);
    expect(added.frame).toBe('hidden');
    expect(added.vaults?.c3).toEqual({ path: '/home/ada/Journal', ts: 5 });
    expect(addVault({}, '/home/ada/Journal', 'c3', 5).vaults).toEqual({ c3: { open: true, path: '/home/ada/Journal', ts: 5 } });
  });

  it('does not add a folder twice', () => {
    expect(addVault(file, '/home/ada/Notes/', 'c3', 5)).toBe(file);
  });

  it('removes a vault and keeps the rest', () => {
    expect(registeredVaults(removeVault(file, '/home/ada/Notes'))).toEqual(['/home/ada/Work']);
    expect(removeVault(file, '/home/ada/Notes').frame).toBe('hidden');
  });
});

describe('obsidianDebUrl', () => {
  const base = 'https://github.com/obsidianmd/obsidian-releases/releases/download/v1.12.7';

  it('picks the amd64 .deb', () => {
    expect(obsidianDebUrl({
      assets: [
        { browser_download_url: `${base}/Obsidian-1.12.7.AppImage`, name: 'Obsidian-1.12.7.AppImage' },
        { browser_download_url: `${base}/obsidian_1.12.7_amd64.deb`, name: 'obsidian_1.12.7_amd64.deb' },
      ],
    })).toBe(`${base}/obsidian_1.12.7_amd64.deb`);
  });

  it('fails without one, or with a link elsewhere', () => {
    expect(() => obsidianDebUrl({ assets: [] })).toThrow(/no \.deb/);
    expect(() => obsidianDebUrl(null)).toThrow(/no \.deb/);
    expect(() => obsidianDebUrl({ assets: [{ browser_download_url: 'https://example.com/obsidian_1.0.0_amd64.deb', name: 'obsidian_1.0.0_amd64.deb' }] })).toThrow(/no \.deb/);
  });
});
