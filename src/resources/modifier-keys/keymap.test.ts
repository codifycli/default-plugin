import { describe, expect, it } from 'vitest';

import {
  HID,
  findConflict,
  formatGsettingsStringArray,
  fromHidMappings,
  fromXkbOptions,
  hidutilJson,
  launchAgentPlist,
  linuxBackendFor,
  mergeRemaps,
  parseGsettingsStringArray,
  parseKxkbOptions,
  parseLaunchAgent,
  replaceXkbOptions,
  toHidMappings,
  toXkbOptions,
} from './keymap.js';

describe('findConflict', () => {
  it('allows remaps that use different keys', () => {
    expect(findConflict({ capsLock: 'escape', swap: ['command-control'] })).toBeNull();
    expect(findConflict({ swap: ['capsLock-escape', 'option-command'] })).toBeNull();
  });

  it('rejects two remaps of the same key', () => {
    expect(findConflict({ swap: ['command-control', 'option-command'] })).toMatch(/command/);
    expect(findConflict({ capsLock: 'control', swap: ['capsLock-escape'] })).toMatch(/capsLock/);
  });
});

describe('mergeRemaps', () => {
  it('keeps what the config leaves out', () => {
    expect(mergeRemaps({ capsLock: 'escape' }, { swap: ['command-control'] }))
      .toEqual({ capsLock: 'escape', swap: ['command-control'] });
  });

  it('replaces the swap list when it is declared', () => {
    expect(mergeRemaps({ swap: ['command-control'] }, { swap: ['option-command'] })).toEqual({ swap: ['option-command'] });
    expect(mergeRemaps({ swap: ['command-control'] }, { swap: [] })).toEqual({});
  });

  it('drops a kept remap that conflicts with the config', () => {
    expect(mergeRemaps({ capsLock: 'escape' }, { swap: ['capsLock-control'] })).toEqual({ swap: ['capsLock-control'] });
    expect(mergeRemaps({ swap: ['capsLock-control', 'command-control'] }, { capsLock: 'escape' }))
      .toEqual({ capsLock: 'escape', swap: ['command-control'] });
  });
});

describe('macOS mappings', () => {
  it('maps Caps Lock one way and swaps both ways on both sides', () => {
    expect(toHidMappings({ capsLock: 'control' })).toEqual([{ src: HID.capsLock, dst: HID.leftControl }]);
    expect(toHidMappings({ swap: ['command-control'] })).toEqual([
      { src: HID.leftCommand, dst: HID.leftControl },
      { src: HID.leftControl, dst: HID.leftCommand },
      { src: HID.rightCommand, dst: HID.rightControl },
      { src: HID.rightControl, dst: HID.rightCommand },
    ]);
  });

  it('reads back what it writes', () => {
    for (const remaps of [
      { capsLock: 'escape' as const, swap: ['command-control' as const] },
      { swap: ['option-command' as const, 'capsLock-control' as const] },
      { capsLock: 'backspace' as const },
    ]) {
      expect(fromHidMappings(toHidMappings(remaps))).toEqual(remaps);
    }
  });

  it('ignores a half swap', () => {
    expect(fromHidMappings([{ src: HID.leftCommand, dst: HID.leftControl }])).toEqual({});
  });

  it('writes the hidutil JSON with hex codes', () => {
    expect(hidutilJson([{ src: HID.capsLock, dst: HID.escape }]))
      .toBe('{"UserKeyMapping":[{"HIDKeyboardModifierMappingSrc":0x700000039,"HIDKeyboardModifierMappingDst":0x700000029}]}');
    expect(hidutilJson([])).toBe('{"UserKeyMapping":[]}');
  });

  it('round trips through the LaunchAgent', () => {
    const mappings = toHidMappings({ capsLock: 'control', swap: ['option-command'] });
    const plist = launchAgentPlist(mappings);
    expect(plist).toContain('<string>/usr/bin/hidutil</string>');
    expect(plist).toContain('<true/>');
    expect(parseLaunchAgent(plist)).toEqual(mappings);
    expect(parseLaunchAgent('<plist></plist>')).toEqual([]);
  });
});

describe('Linux XKB options', () => {
  it('maps remaps to options', () => {
    expect(toXkbOptions({ capsLock: 'control', swap: ['command-control'] }))
      .toEqual(['ctrl:nocaps', 'ctrl:swap_lwin_lctl', 'ctrl:swap_rwin_rctl']);
    expect(toXkbOptions({ swap: ['capsLock-escape', 'option-command'] })).toEqual(['caps:swapescape', 'altwin:swap_alt_win']);
  });

  it('reads remaps from options', () => {
    expect(fromXkbOptions(['compose:ralt', 'ctrl:nocaps', 'altwin:swap_alt_win']))
      .toEqual({ capsLock: 'control', swap: ['option-command'] });
    // Only the left side swapped is not the swap Codify sets
    expect(fromXkbOptions(['ctrl:swap_lwin_lctl'])).toEqual({});
  });

  it('keeps the options it does not manage', () => {
    expect(replaceXkbOptions(['compose:ralt', 'ctrl:nocaps', 'grp:alt_shift_toggle'], { capsLock: 'escape' }))
      .toEqual(['compose:ralt', 'grp:alt_shift_toggle', 'caps:escape']);
    expect(replaceXkbOptions(['ctrl:swapcaps'], {})).toEqual([]);
  });

  it('parses and formats gsettings lists', () => {
    expect(parseGsettingsStringArray('@as []')).toEqual([]);
    expect(parseGsettingsStringArray("['ctrl:nocaps', 'compose:ralt']\n")).toEqual(['ctrl:nocaps', 'compose:ralt']);
    expect(formatGsettingsStringArray([])).toBe('"@as []"');
    expect(formatGsettingsStringArray(['ctrl:nocaps', 'compose:ralt'])).toBe('"[\'ctrl:nocaps\', \'compose:ralt\']"');
  });

  it('parses kxkbrc options', () => {
    expect(parseKxkbOptions('ctrl:nocaps,compose:ralt\n')).toEqual(['ctrl:nocaps', 'compose:ralt']);
    expect(parseKxkbOptions('')).toEqual([]);
  });

  it('picks the desktop', () => {
    expect(linuxBackendFor('ubuntu:GNOME')).toBe('gnome');
    expect(linuxBackendFor('KDE')).toBe('kde');
    expect(linuxBackendFor('sway')).toBeNull();
    expect(linuxBackendFor(undefined)).toBeNull();
  });
});
