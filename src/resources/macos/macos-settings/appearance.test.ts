import { describe, expect, it } from 'vitest';

import { appearanceAppleScriptCommand, appearanceDefaultsCommands, appearanceFromDefaults } from './appearance.js';

describe('macOS appearance', () => {
  it('reads light, dark and auto from defaults', () => {
    expect(appearanceFromDefaults(null, null)).toBe('light');
    expect(appearanceFromDefaults('Dark', null)).toBe('dark');
    expect(appearanceFromDefaults('Dark\n', false)).toBe('dark');
    expect(appearanceFromDefaults('Light', false)).toBe('light');
    expect(appearanceFromDefaults(null, true)).toBe('auto');
    expect(appearanceFromDefaults('Dark', true)).toBe('auto');
  });

  it('writes the keys for each mode', () => {
    expect(appearanceDefaultsCommands('auto')).toEqual([
      'defaults write NSGlobalDomain AppleInterfaceStyleSwitchesAutomatically -bool true',
    ]);
    expect(appearanceDefaultsCommands('dark')).toContain('defaults write NSGlobalDomain AppleInterfaceStyle -string Dark');
    expect(appearanceDefaultsCommands('light')).toContain('defaults delete NSGlobalDomain AppleInterfaceStyle');
  });

  it('builds the AppleScript that applies light or dark right away', () => {
    expect(appearanceAppleScriptCommand('dark')).toContain('set dark mode to true');
    expect(appearanceAppleScriptCommand('light')).toContain('set dark mode to false');
  });
});
