import { describe, expect, it } from 'vitest';

import { createResources } from '../../plugin-resources.js';
import { windowsFolders } from '../../utils/windows-paths.js';
import { BrowserResource, windowsExePaths } from './browser-resource.js';

const folders = windowsFolders({
  APPDATA: 'C:\\Users\\dev\\AppData\\Roaming',
  LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local',
  ProgramFiles: 'C:\\Program Files',
  'ProgramFiles(x86)': 'C:\\Program Files (x86)',
  USERPROFILE: 'C:\\Users\\dev',
});

const browsers = createResources().filter((r): r is BrowserResource => r instanceof BrowserResource);

function definition(type: string) {
  const resource = browsers.find((r) => r.getSettings().id === type)!;
  return (resource as unknown as { browser: BrowserResource['browser'] }).browser;
}

describe('browsers on Windows', () => {
  it('every browser has a winget id and install paths', () => {
    expect(browsers.map((b) => b.getSettings().id).sort())
      .toEqual(['brave-browser', 'firefox', 'google-chrome', 'microsoft-edge', 'vivaldi']);
    for (const browser of browsers) {
      const { windows } = definition(browser.getSettings().id);
      expect(windows.wingetId).toMatch(/^[\w-]+\.[\w.-]+$/);
      expect(windows.exes.length).toBeGreaterThan(0);
    }
  });

  it('finds Chrome for every user and for the user', () => {
    expect(windowsExePaths(definition('google-chrome').windows, folders)).toEqual([
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Users\\dev\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe',
    ]);
  });

  it('never uninstalls Edge, which is part of Windows', () => {
    expect(definition('microsoft-edge').windows.partOfWindows).toBe(true);
    expect(windowsExePaths(definition('microsoft-edge').windows, folders)[0])
      .toBe('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');
  });
});
