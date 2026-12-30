import { describe, expect, it } from 'vitest';

import { cursorWindowsCliCandidates, cursorWindowsInstallDir, cursorWindowsSettingsPath, findCursorApps, findCursorCliInApps } from './cursor-paths.js';

function existing(paths: string[]) {
  const set = new Set(paths);
  return async (filePath: string) => set.has(filePath);
}

describe('findCursorApps', () => {
  it('finds Cursor.app', async () => {
    expect(await findCursorApps('/Applications', existing(['/Applications/Cursor.app'])))
      .toEqual(['/Applications/Cursor.app']);
  });

  it('finds Grok Build.app, which the cursor cask installs since the rename', async () => {
    expect(await findCursorApps('/Applications', existing(['/Applications/Grok Build.app'])))
      .toEqual(['/Applications/Grok Build.app']);
  });

  it('returns nothing when neither is installed', async () => {
    expect(await findCursorApps('/Applications', existing([]))).toEqual([]);
  });
});

describe('findCursorCliInApps', () => {
  it('uses bin/cursor in Cursor.app', async () => {
    const cli = '/Applications/Cursor.app/Contents/Resources/app/bin/cursor';
    expect(await findCursorCliInApps('/Applications', existing(['/Applications/Cursor.app', cli]))).toBe(cli);
  });

  it('uses bin/code in Grok Build.app', async () => {
    const cli = '/Applications/Grok Build.app/Contents/Resources/app/bin/code';
    expect(await findCursorCliInApps('/Applications', existing(['/Applications/Grok Build.app', cli]))).toBe(cli);
  });

  it('returns null when no app is installed', async () => {
    expect(await findCursorCliInApps('/Applications', existing([]))).toBeNull();
  });
});

describe('Cursor on Windows', () => {
  it('installs into %LOCALAPPDATA%\\Programs\\cursor', () => {
    expect(cursorWindowsInstallDir('C:\\Users\\dev\\AppData\\Local')).toBe('C:\\Users\\dev\\AppData\\Local\\Programs\\cursor');
  });

  it('looks for cursor.cmd, then code.cmd', () => {
    expect(cursorWindowsCliCandidates('C:\\Users\\dev\\AppData\\Local')).toEqual([
      'C:\\Users\\dev\\AppData\\Local\\Programs\\cursor\\resources\\app\\bin\\cursor.cmd',
      'C:\\Users\\dev\\AppData\\Local\\Programs\\cursor\\resources\\app\\bin\\code.cmd',
    ]);
  });

  it('keeps settings.json under %APPDATA%', () => {
    expect(cursorWindowsSettingsPath('C:\\Users\\dev\\AppData\\Roaming')).toBe('C:\\Users\\dev\\AppData\\Roaming\\Cursor\\User\\settings.json');
  });
});
