import { PackageManager, wingetInstallCommand } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { windowsFolders } from '../../utils/windows-paths.js';
import { dockerDesktopExe, dockerDesktopUserData, dockerDesktopWingetOptions } from './docker-windows.js';

const folders = windowsFolders({
  APPDATA: 'C:\\Users\\dev\\AppData\\Roaming',
  LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local',
  ProgramFiles: 'C:\\Program Files',
  USERPROFILE: 'C:\\Users\\dev',
});

describe('Docker Desktop on Windows', () => {
  it('finds Docker Desktop in Program Files', () => {
    expect(dockerDesktopExe(folders)).toBe('C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe');
  });

  it('accepts the license through the installer\'s arguments', () => {
    const options = dockerDesktopWingetOptions(true);
    expect(wingetInstallCommand('Docker.DockerDesktop', options?.[PackageManager.WINGET]?.flags))
      .toBe('winget install --id \'Docker.DockerDesktop\' --exact --silent --accept-package-agreements --accept-source-agreements --disable-interactivity --override \'install --quiet --accept-license\'');
    expect(dockerDesktopWingetOptions(false)).toBeUndefined();
  });

  it('removes the user\'s Docker folders', () => {
    expect(dockerDesktopUserData(folders)).toEqual([
      'C:\\Users\\dev\\.docker',
      'C:\\Users\\dev\\AppData\\Roaming\\Docker',
      'C:\\Users\\dev\\AppData\\Roaming\\Docker Desktop',
      'C:\\Users\\dev\\AppData\\Local\\Docker',
    ]);
  });
});
