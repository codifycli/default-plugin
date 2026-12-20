import { describe, expect, it } from 'vitest';

import {
  expandArchiveCommand,
  fontRegistryName,
  registerFontsScript,
  registryEntries,
  unregisterFontsScript,
  windowsFontDirectory,
  windowsRecordsDirectory,
} from './nerd-fonts-windows.js';

const LOCAL = 'C:\\Users\\dev\\AppData\\Local';

describe('Nerd Fonts on Windows', () => {
  it('installs into the user\'s Fonts folder', () => {
    expect(windowsFontDirectory(LOCAL)).toBe('C:\\Users\\dev\\AppData\\Local\\Microsoft\\Windows\\Fonts');
    expect(windowsRecordsDirectory(LOCAL)).toBe('C:\\Users\\dev\\AppData\\Local\\Codify\\nerd-fonts');
  });

  it('names registry values after the file and its format', () => {
    expect(fontRegistryName(`${LOCAL}\\Microsoft\\Windows\\Fonts\\JetBrainsMonoNerdFont-Bold.ttf`)).toBe('JetBrainsMonoNerdFont-Bold (TrueType)');
    expect(fontRegistryName('C:\\Fonts\\Hack Regular.OTF')).toBe('Hack Regular (OpenType)');
    expect(registryEntries(['C:\\Fonts\\A.ttf'])).toEqual([{ name: 'A (TrueType)', path: 'C:\\Fonts\\A.ttf' }]);
  });

  it('registers the fonts of a list file for the user', () => {
    const script = registerFontsScript('C:\\Temp\\it\'s\\fonts.json');
    expect(script).toContain('$codifyKey = \'HKCU:\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts\'');
    expect(script).toContain('Get-Content -LiteralPath \'C:\\Temp\\it\'\'s\\fonts.json\' -Raw -Encoding UTF8 | ConvertFrom-Json');
    expect(script).toContain('New-ItemProperty -LiteralPath $codifyKey -Name $codifyFont.name -PropertyType String -Value $codifyFont.path -Force');
    expect(script).toContain('AddFontResource($codifyFont.path)');
    expect(script).toContain('SendMessageTimeout([IntPtr]0xffff, 0x1D');
  });

  it('unregisters them before deleting', () => {
    const script = unregisterFontsScript('C:\\Temp\\fonts.json');
    expect(script).toContain('RemoveFontResource($codifyFont.path)');
    expect(script).toContain('Remove-ItemProperty -LiteralPath $codifyKey -Name $codifyFont.name -ErrorAction SilentlyContinue');
    expect(script).not.toContain('AddFontResource($codifyFont');
  });

  it('expands archives with Expand-Archive', () => {
    expect(expandArchiveCommand('C:\\Temp\\Meslo.zip', 'C:\\Temp\\extracted'))
      .toBe('Expand-Archive -LiteralPath \'C:\\Temp\\Meslo.zip\' -DestinationPath \'C:\\Temp\\extracted\' -Force');
  });
});
