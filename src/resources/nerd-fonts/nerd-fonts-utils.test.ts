import { describe, expect, it } from 'vitest';

import {
  FONT_NAME_REGEX,
  fontDirectory,
  fontDownloadUrl,
  isFontFile,
  parseRecord,
  recordsDirectory,
  sameFont,
  stringifyRecord,
} from './nerd-fonts-utils.js';

describe('nerd-fonts helpers', () => {
  it('accepts the release archive names', () => {
    for (const name of ['JetBrainsMono', 'FiraCode', 'Go-Mono', 'iA-Writer', '0xProto', '3270', 'NerdFontsSymbolsOnly']) {
      expect(FONT_NAME_REGEX.test(name)).toBe(true);
    }

    for (const name of ['', '../evil', 'Fira Code', 'Fira;rm', '-flag']) {
      expect(FONT_NAME_REGEX.test(name)).toBe(false);
    }
  });

  it('downloads the newest release', () => {
    expect(fontDownloadUrl('JetBrainsMono'))
      .toBe('https://github.com/ryanoasis/nerd-fonts/releases/latest/download/JetBrainsMono.zip');
  });

  it('puts fonts where each OS looks for them', () => {
    expect(fontDirectory('Meslo', true, {}, '/Users/me')).toBe('/Users/me/Library/Fonts');
    expect(fontDirectory('Meslo', false, {}, '/home/me')).toBe('/home/me/.local/share/fonts/NerdFonts/Meslo');
    expect(fontDirectory('Meslo', false, { XDG_DATA_HOME: '/data' }, '/home/me')).toBe('/data/fonts/NerdFonts/Meslo');
  });

  it('keeps its records outside the fonts folder', () => {
    expect(recordsDirectory(true, {}, '/Users/me')).toBe('/Users/me/Library/Application Support/Codify/nerd-fonts');
    expect(recordsDirectory(false, {}, '/home/me')).toBe('/home/me/.local/share/codify/nerd-fonts');
  });

  it('copies only font files', () => {
    expect(isFontFile('JetBrainsMonoNerdFont-Regular.ttf')).toBe(true);
    expect(isFontFile('Some-Font.OTF')).toBe(true);
    expect(isFontFile('README.md')).toBe(false);
    expect(isFontFile('OFL.txt')).toBe(false);
  });

  it('compares names without case', () => {
    expect(sameFont('JetBrainsMono', 'jetbrainsmono')).toBe(true);
    expect(sameFont('FiraCode', 'FiraMono')).toBe(false);
  });

  it('reads back the records it writes', () => {
    const record = { font: 'Hack', installed: ['/a/HackNerdFont-Regular.ttf'], existing: ['/a/Other.ttf'] };
    expect(parseRecord(stringifyRecord(record))).toEqual(record);
    expect(parseRecord('{"font":"Hack","installed":["/a"]}')).toEqual({ font: 'Hack', installed: ['/a'], existing: [] });
    expect(parseRecord('not json')).toBeNull();
    expect(parseRecord('{"installed":[]}')).toBeNull();
  });
});
