import { describe, expect, it } from 'vitest';

import { debEntriesToUnpack, emptyParentsToRemove, iconLinks, installedPaths, normalizeEntry } from './deb-files.js';

// What `bsdtar -tf data.tar.xz` lists for Chrome's .deb (shortened)
const ENTRIES = [
  './',
  './etc/',
  './etc/cron.daily/',
  './etc/cron.daily/google-chrome',
  './opt/',
  './opt/google/',
  './opt/google/chrome/',
  './opt/google/chrome/chrome',
  './opt/google/chrome/chrome-sandbox',
  './opt/google/chrome/google-chrome',
  './opt/google/chrome/product_logo_128.png',
  './opt/google/chrome/product_logo_24.png',
  './opt/google/chrome/default-app-block',
  './opt/google/chrome/locales/en-US.pak',
  './usr/',
  './usr/bin/',
  './usr/bin/google-chrome-stable',
  './usr/share/applications/google-chrome.desktop',
  '',
];

describe('debEntriesToUnpack', () => {
  it('keeps the files and links under /opt and /usr, as listed', () => {
    expect(debEntriesToUnpack(ENTRIES)).toEqual([
      './opt/google/chrome/chrome',
      './opt/google/chrome/chrome-sandbox',
      './opt/google/chrome/google-chrome',
      './opt/google/chrome/product_logo_128.png',
      './opt/google/chrome/product_logo_24.png',
      './opt/google/chrome/default-app-block',
      './opt/google/chrome/locales/en-US.pak',
      './usr/bin/google-chrome-stable',
      './usr/share/applications/google-chrome.desktop',
    ]);
  });

  it('reads archives without the ./ prefix', () => {
    expect(debEntriesToUnpack(['opt/brave.com/brave/brave', 'etc/default/brave-browser', 'usr/bin/'])).toEqual(['opt/brave.com/brave/brave']);
  });
});

describe('installedPaths', () => {
  it('makes the entries absolute', () => {
    expect(installedPaths(['./opt/a', 'usr/bin/b'])).toEqual(['/opt/a', '/usr/bin/b']);
    expect(normalizeEntry('./usr/bin/x\r')).toBe('usr/bin/x');
  });
});

describe('iconLinks', () => {
  it('links the product logos of the app folder into the hicolor theme', () => {
    const paths = installedPaths(debEntriesToUnpack(ENTRIES));
    expect(iconLinks(paths, '/opt/google/chrome/', 'google-chrome')).toEqual([
      { source: '/opt/google/chrome/product_logo_128.png', target: '/usr/share/icons/hicolor/128x128/apps/google-chrome.png' },
      { source: '/opt/google/chrome/product_logo_24.png', target: '/usr/share/icons/hicolor/24x24/apps/google-chrome.png' },
    ]);
  });
});

describe('emptyParentsToRemove', () => {
  it('lists the parents under /opt, deepest first', () => {
    expect(emptyParentsToRemove('/opt/google/chrome')).toEqual(['/opt/google']);
    expect(emptyParentsToRemove('/opt/microsoft/msedge')).toEqual(['/opt/microsoft']);
    expect(emptyParentsToRemove('/opt/app')).toEqual([]);
  });
});
