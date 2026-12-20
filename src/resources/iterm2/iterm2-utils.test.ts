import { describe, expect, it } from 'vitest';

import { isProfileEqual, parseNormalFont, parseProfilesFile, profileGuid, profilesFile, toDynamicProfile } from './iterm2-utils.js';

describe('iterm2 utils', () => {
  it('makes a stable Guid from the profile name', () => {
    expect(profileGuid('Codify')).toBe(profileGuid('Codify'));
    expect(profileGuid('Codify')).not.toBe(profileGuid('Dev'));
    expect(profileGuid('Codify')).toMatch(/^[\dA-F]{8}-[\dA-F]{4}-[\dA-F]{4}-[\dA-F]{4}-[\dA-F]{12}$/);
  });

  it('parses the Normal Font value', () => {
    expect(parseNormalFont('JetBrainsMonoNF-Regular 14')).toEqual({ font: 'JetBrainsMonoNF-Regular', fontSize: 14 });
    expect(parseNormalFont('Menlo-Regular 12.5')).toEqual({ font: 'Menlo-Regular', fontSize: 12.5 });
    expect(parseNormalFont('Menlo-Regular')).toBeUndefined();
    expect(parseNormalFont(3)).toBeUndefined();
  });

  it('writes a dynamic profile with only the keys the config sets', () => {
    expect(toDynamicProfile({ name: 'Dev', font: 'JetBrainsMonoNF-Regular', fontSize: 14, optionKeyAsMeta: true, workingDirectory: '~/projects' })).toEqual({
      Name: 'Dev',
      Guid: profileGuid('Dev'),
      'Dynamic Profile Parent Name': 'Default',
      'Normal Font': 'JetBrainsMonoNF-Regular 14',
      'Custom Directory': 'Yes',
      'Working Directory': '~/projects',
      'Option Key Sends': 2,
      'Right Option Key Sends': 2,
    });

    expect(toDynamicProfile({ name: 'Big', fontSize: 16 })['Normal Font']).toBe('Menlo-Regular 16');
    expect(toDynamicProfile({ name: 'Plain' })).not.toHaveProperty('Normal Font');
  });

  it('reads back the profiles it writes', () => {
    const profiles = [
      { name: 'Dev', font: 'SFMono-Regular', fontSize: 14, command: 'tmux', unlimitedScrollback: true, columns: 120, rows: 35, optionKeyAsMeta: false },
      { name: 'Plain' },
    ];
    expect(parseProfilesFile(profilesFile(profiles))).toEqual(profiles);
    expect(parseProfilesFile('not json')).toBeUndefined();
    expect(parseProfilesFile('{"Profiles": [{"Guid": "x"}]}')).toEqual([]);
  });

  it('compares profiles the way they are written', () => {
    expect(isProfileEqual({ name: 'Big', fontSize: 16 }, { name: 'Big', font: 'Menlo-Regular', fontSize: 16 })).toBe(true);
    expect(isProfileEqual({ name: 'Big', fontSize: 16 }, { name: 'Big', font: 'Menlo-Regular', fontSize: 14 })).toBe(false);
    expect(isProfileEqual({ name: 'Dev', optionKeyAsMeta: true }, { name: 'Dev', optionKeyAsMeta: true })).toBe(true);
    expect(isProfileEqual({ name: 'Dev' }, { name: 'Dev', optionKeyAsMeta: true })).toBe(false);
  });
});
