import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { parseJsonc } from '../../utils/jsonc.js';
import {
  defaultProfileName,
  findSettingsFile,
  readTerminalSettings,
  removeTerminalSettings,
  settingsCandidates,
  withoutEmptyProfileDefaults,
  writeTerminalSettings,
} from './terminal-utils.js';

const LOCAL = 'C:\\Users\\dev\\AppData\\Local';

const SETTINGS = `{
    "$help": "https://aka.ms/terminal-documentation",
    // PowerShell 7
    "defaultProfile": "{574e775e-4f2a-5b96-ac1e-a2962a402336}",
    "profiles":
    {
        "defaults": {},
        "list":
        [
            { "guid": "{61c54bbd-c2c6-5271-96e7-009a87ff44bf}", "name": "Windows PowerShell" },
            { "guid": "{574e775e-4f2a-5b96-ac1e-a2962a402336}", "name": "PowerShell", "source": "Windows.Terminal.PowershellCore" },
            { "guid": "{2c4de342-38b7-51cf-b940-2309a097f518}", "name": "Ubuntu", "source": "Windows.Terminal.Wsl" }
        ]
    },
    "schemes": []
}
`;

describe('windows-terminal utils', () => {
  it('looks for settings.json in the Store, Preview and unpackaged folders', async () => {
    const candidates = settingsCandidates(LOCAL);
    expect(candidates).toEqual([
      path.join(LOCAL, 'Packages', 'Microsoft.WindowsTerminal_8wekyb3d8bbwe', 'LocalState', 'settings.json'),
      path.join(LOCAL, 'Packages', 'Microsoft.WindowsTerminalPreview_8wekyb3d8bbwe', 'LocalState', 'settings.json'),
      path.join(LOCAL, 'Microsoft', 'Windows Terminal', 'settings.json'),
    ]);

    expect(await findSettingsFile(LOCAL, async (file) => file === candidates[2])).toBe(candidates[2]);
    expect(await findSettingsFile(LOCAL, async () => false)).toBe(candidates[0]);
  });

  it('reads the default profile by name', () => {
    const settings = parseJsonc(SETTINGS) as Record<string, never>;
    expect(defaultProfileName(settings)).toBe('PowerShell');
    expect(defaultProfileName({ defaultProfile: 'Ubuntu' } as never)).toBe('Ubuntu');
    expect(defaultProfileName({} as never)).toBeUndefined();
  });

  it('reads the settings', () => {
    expect(readTerminalSettings(SETTINGS)).toEqual({ defaultProfile: 'PowerShell', profileDefaults: {} });

    const legacy = '{ "theme": "dark", "copyOnSelect": true, "profiles": { "defaults": { "fontFace": "Consolas", "fontSize": 11, "opacity": 80 } } }';
    expect(readTerminalSettings(legacy)).toEqual({
      copyOnSelect: true,
      profileDefaults: { fontFace: 'Consolas', fontSize: 11, opacity: 80 },
      theme: 'dark',
    });
  });

  it('writes the default profile as its GUID and keeps the comments', () => {
    const result = writeTerminalSettings(SETTINGS, { defaultProfile: 'ubuntu', theme: 'system' });
    expect(result).toContain('// PowerShell 7\n    "defaultProfile": "{2c4de342-38b7-51cf-b940-2309a097f518}",');
    expect(result).toContain('"schemes": [],\n    "theme": "system"\n}');
    expect(readTerminalSettings(result)).toMatchObject({ defaultProfile: 'Ubuntu', theme: 'system' });
  });

  it('writes a profile that is not listed yet by name', () => {
    expect(readTerminalSettings(writeTerminalSettings(SETTINGS, { defaultProfile: 'Debian' })).defaultProfile).toBe('Debian');
  });

  it('writes the profile defaults', () => {
    const result = writeTerminalSettings(SETTINGS, { profileDefaults: { colorScheme: 'One Half Dark', fontFace: 'Cascadia Code', fontSize: 12 } });
    expect(readTerminalSettings(result).profileDefaults).toEqual({ colorScheme: 'One Half Dark', fontFace: 'Cascadia Code', fontSize: 12 });
    expect((parseJsonc(result) as { profiles: { defaults: unknown } }).profiles.defaults).toEqual({
      colorScheme: 'One Half Dark',
      font: { face: 'Cascadia Code', size: 12 },
    });
  });

  it('starts a settings file that does not exist yet', () => {
    expect(parseJsonc(writeTerminalSettings('', { copyOnSelect: true, profileDefaults: { opacity: 90 } }))).toEqual({
      copyOnSelect: true,
      profiles: { defaults: { opacity: 90 } },
    });
  });

  it('removes what it wrote', () => {
    const written = writeTerminalSettings(SETTINGS, { copyOnSelect: true, profileDefaults: { fontSize: 12 }, theme: 'dark' });
    const removed = removeTerminalSettings(written, { copyOnSelect: true, profileDefaults: { fontSize: 12 }, theme: 'dark' });
    expect(readTerminalSettings(removed)).toEqual({ defaultProfile: 'PowerShell', profileDefaults: {} });
    expect(parseJsonc(removed)).toMatchObject({ profiles: { defaults: { font: {} } } });
  });

  it('leaves out empty profile defaults unless the config asks for an empty object', () => {
    expect(withoutEmptyProfileDefaults({ theme: 'dark', profileDefaults: {} }, { fontSize: 12 })).toEqual({ theme: 'dark' });
    expect(withoutEmptyProfileDefaults({ profileDefaults: {} }, undefined)).toEqual({});
    expect(withoutEmptyProfileDefaults({ profileDefaults: {} }, {})).toEqual({ profileDefaults: {} });
    expect(withoutEmptyProfileDefaults({ profileDefaults: { fontSize: 12 } }, undefined)).toEqual({ profileDefaults: { fontSize: 12 } });
  });
});
