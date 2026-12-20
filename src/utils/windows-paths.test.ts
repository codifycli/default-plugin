import { describe, expect, it } from 'vitest';

import { commandArg, nativeCommand, recycleFileCommand, outputLines, programCommand, windowsCommandLineArg, windowsFolders } from './windows-paths.js';

describe('windows-paths', () => {
  it('quotes arguments for PowerShell on Windows and a POSIX shell elsewhere', () => {
    expect(commandArg('it\'s', true)).toBe('\'it\'\'s\'');
    expect(commandArg('it\'s', false)).toBe(String.raw`'it'\''s'`);
    expect(commandArg('$(evil)', true)).toBe('\'$(evil)\'');
  });

  it('runs a program through the call operator on Windows', () => {
    expect(programCommand('C:\\Program Files\\Microsoft VS Code\\bin\\code.cmd', ['--install-extension', 'ms-python.python'], true))
      .toBe('& \'C:\\Program Files\\Microsoft VS Code\\bin\\code.cmd\' \'--install-extension\' \'ms-python.python\'');
    expect(programCommand('/usr/bin/code', ['--list-extensions'], false)).toBe('\'/usr/bin/code\' \'--list-extensions\'');
  });

  it('reads the Windows folders from the environment', () => {
    expect(windowsFolders({
      APPDATA: 'C:\\Users\\dev\\AppData\\Roaming',
      LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local',
      ProgramFiles: 'D:\\Programs',
      'ProgramFiles(x86)': 'D:\\Programs (x86)',
      USERPROFILE: 'C:\\Users\\dev',
    }, '/ignored')).toEqual({
      appData: 'C:\\Users\\dev\\AppData\\Roaming',
      localAppData: 'C:\\Users\\dev\\AppData\\Local',
      programFiles: 'D:\\Programs',
      programFilesX86: 'D:\\Programs (x86)',
      userProfile: 'C:\\Users\\dev',
    });
  });

  it('falls back to the folders under the profile', () => {
    expect(windowsFolders({ USERPROFILE: 'C:\\Users\\dev' })).toEqual({
      appData: 'C:\\Users\\dev\\AppData\\Roaming',
      localAppData: 'C:\\Users\\dev\\AppData\\Local',
      programFiles: 'C:\\Program Files',
      programFilesX86: 'C:\\Program Files (x86)',
      userProfile: 'C:\\Users\\dev',
    });
  });

  it('splits output lines ending with carriage returns', () => {
    expect(outputLines('ms-python.python\r\neamodio.gitlens\r\n\r\n')).toEqual(['ms-python.python', 'eamodio.gitlens']);
  });
});

describe('windowsCommandLineArg', () => {
  it('leaves plain arguments alone', () => {
    expect(windowsCommandLineArg('-t')).toBe('-t');
    expect(windowsCommandLineArg('C:\\Users\\dev\\.ssh\\id_ed25519')).toBe('C:\\Users\\dev\\.ssh\\id_ed25519');
  });

  it('keeps empty arguments', () => {
    expect(windowsCommandLineArg('')).toBe('""');
  });

  it('quotes spaces and escapes quotes and the backslashes before them', () => {
    expect(windowsCommandLineArg('Ada Lovelace')).toBe('"Ada Lovelace"');
    expect(windowsCommandLineArg('say "hi"')).toBe('"say \\"hi\\""');
    expect(windowsCommandLineArg('a\\"b')).toBe('"a\\\\\\"b"');
    expect(windowsCommandLineArg('C:\\My Keys\\')).toBe('"C:\\My Keys\\\\"');
  });
});

describe('nativeCommand', () => {
  it('passes the exact command line through ProcessStartInfo', () => {
    const command = nativeCommand('ssh-keygen', ['-f', 'C:\\Users\\dev\\.ssh\\id_ed25519', '-N', '', '-C', 'it\'s me']);
    expect(command).toContain('$codifyStart.FileName = (Get-Command \'ssh-keygen\' -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source');
    expect(command).toContain('$codifyStart.Arguments = \'-f C:\\Users\\dev\\.ssh\\id_ed25519 -N "" -C "it\'\'s me"\'');
    expect(command).toContain('exit $codifyProcess.ExitCode');
  });
});

describe('recycleFileCommand', () => {
  it('sends the file to the Recycle Bin', () => {
    expect(recycleFileCommand('C:\\Users\\dev\\it\'s.txt')).toBe([
      'Add-Type -AssemblyName Microsoft.VisualBasic',
      '[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile(\'C:\\Users\\dev\\it\'\'s.txt\', \'OnlyErrorDialogs\', \'SendToRecycleBin\')',
    ].join('\n'));
  });
});
