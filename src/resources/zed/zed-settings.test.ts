import { describe, expect, it } from 'vitest';

import { changeSettings, customMcpServers, listedExtensions, parseSettings, zedSettingsPath } from './zed-settings.js';

// What Zed writes the first time its settings are opened
const INITIAL = `// Zed settings
//
// For information on how to configure Zed, see https://zed.dev/docs/configuring-zed
{
  "ui_font_size": 16,
  "theme": {
    "mode": "system",
    "dark": "One Dark",
  },
}
`;

describe('Zed settings', () => {
  it('finds settings.json', () => {
    expect(zedSettingsPath('/home/ada', undefined)).toBe('/home/ada/.config/zed/settings.json');
    expect(zedSettingsPath('/home/ada', '/home/ada/.cfg')).toBe('/home/ada/.cfg/zed/settings.json');
  });

  it('reads comments and trailing commas', () => {
    expect(parseSettings(INITIAL)).toEqual({ ui_font_size: 16, theme: { mode: 'system', dark: 'One Dark' } });
    expect(parseSettings('')).toEqual({});
  });

  it('refuses a broken file', () => {
    expect(() => parseSettings('{\n  "vim_mode": tru\n}')).toThrow(/line 2/);
  });

  it('changes keys and keeps the comments and other settings', () => {
    const changed = changeSettings(INITIAL, [
      ['vim_mode', true],
      [['auto_install_extensions', 'toml'], true],
      ['ui_font_size', undefined],
    ]);
    expect(changed).toContain('// For information on how to configure Zed');
    expect(parseSettings(changed)).toEqual({
      theme: { mode: 'system', dark: 'One Dark' },
      vim_mode: true,
      auto_install_extensions: { toml: true },
    });
  });

  it('starts a new file and ignores keys that are not there', () => {
    expect(parseSettings(changeSettings('', [['vim_mode', true]]))).toEqual({ vim_mode: true });
    expect(parseSettings(changeSettings(INITIAL, [['missing', undefined], [['context_servers', 'x'], undefined]])))
      .toEqual(parseSettings(INITIAL));
  });

  it('lists the extensions to install', () => {
    expect(listedExtensions({ auto_install_extensions: { toml: true, html: false } })).toEqual(['toml']);
    expect(listedExtensions({})).toEqual([]);
  });

  it('leaves the servers of extensions out', () => {
    expect(customMcpServers({
      context_servers: {
        playwright: { command: 'npx', args: ['-y', '@playwright/mcp'] },
        docs: { url: 'https://example.com/mcp' },
        'mcp-server-github': { settings: { token: 'x' } },
      },
    })).toEqual({
      playwright: { command: 'npx', args: ['-y', '@playwright/mcp'] },
      docs: { url: 'https://example.com/mcp' },
    });
  });
});
