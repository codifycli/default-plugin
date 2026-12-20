import { describe, expect, it } from 'vitest';

import { windowsFolders } from '../../utils/windows-paths.js';
import { isVscodeLauncher, vscodeCodeCmdCandidates, vscodeWindowsSettingsPath } from './vscode-windows.js';

const folders = windowsFolders({
  APPDATA: 'C:\\Users\\dev\\AppData\\Roaming',
  LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local',
  ProgramFiles: 'C:\\Program Files',
  USERPROFILE: 'C:\\Users\\dev',
});

describe('VS Code on Windows', () => {
  it('looks for the user install, then the install for every user', () => {
    expect(vscodeCodeCmdCandidates(folders)).toEqual([
      'C:\\Users\\dev\\AppData\\Local\\Programs\\Microsoft VS Code\\bin\\code.cmd',
      'C:\\Program Files\\Microsoft VS Code\\bin\\code.cmd',
    ]);
  });

  it('keeps settings.json under %APPDATA%', () => {
    expect(vscodeWindowsSettingsPath(folders)).toBe('C:\\Users\\dev\\AppData\\Roaming\\Code\\User\\settings.json');
  });

  it('tells VS Code\'s code.cmd from the ones of forks', () => {
    expect(isVscodeLauncher('D:\\Tools\\Microsoft VS Code\\bin\\code.cmd\r\n')).toBe(true);
    expect(isVscodeLauncher('C:\\Users\\dev\\AppData\\Local\\Programs\\cursor\\resources\\app\\bin\\code.cmd')).toBe(false);
  });
});
