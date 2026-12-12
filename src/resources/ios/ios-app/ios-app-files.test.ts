import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';

import { APP_NAME_REGEX } from './ios-app.js';
import { TEMPLATE_COLORS, appIconPng, assetCatalog, crc32, projectYml, swiftSources, targetName } from './ios-app-files.js';

describe('targetName', () => {
  it('makes a Swift type name from the app name', () => {
    expect(targetName('Notes')).toBe('Notes');
    expect(targetName('my notes app')).toBe('MyNotesApp');
    expect(targetName("Kevin's Café!")).toBe('KevinsCafe');
    expect(targetName('2048 Game')).toBe('App2048Game');
  });

  it('accepts app names people use', () => {
    expect(APP_NAME_REGEX.test('Notes')).toBe(true);
    expect(APP_NAME_REGEX.test("Kevin's Café")).toBe(true);
    expect(APP_NAME_REGEX.test('a'.repeat(31))).toBe(false);
    expect(APP_NAME_REGEX.test('Notes"; rm -rf')).toBe(false);
  });
});

describe('projectYml', () => {
  it('sets up signing, the bundle ID and the Info.plist keys TestFlight checks', () => {
    const yml = projectYml({ appName: 'My Notes', bundleId: 'com.yourname.notes', teamId: 'AB12CD34EF' });
    expect(yml).toContain('name: MyNotes');
    expect(yml).toContain('    DEVELOPMENT_TEAM: AB12CD34EF\n');
    expect(yml).toContain('CODE_SIGN_STYLE: Automatic');
    expect(yml).toContain('PRODUCT_BUNDLE_IDENTIFIER: com.yourname.notes');
    expect(yml).toContain('INFOPLIST_KEY_CFBundleDisplayName: "My Notes"');
    expect(yml).toContain('ITSAppUsesNonExemptEncryption: false');
    expect(yml).toContain('INFOPLIST_KEY_UILaunchScreen_Generation: "YES"');
    expect(yml).toContain('ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon');
  });

  it('leaves the team to Xcode when there is none', () => {
    expect(projectYml({ appName: 'Notes', bundleId: 'com.yourname.notes' })).not.toContain('DEVELOPMENT_TEAM');
  });
});

describe('swiftSources', () => {
  it('names the app struct after the target', () => {
    expect(Object.keys(swiftSources('notes', 'My Notes')).sort()).toEqual(['MyNotesApp.swift', 'Note.swift', 'NoteEditor.swift', 'NotesView.swift']);
    expect(swiftSources('notes', 'My Notes')['MyNotesApp.swift']).toContain('struct MyNotesApp: App {');
    expect(Object.keys(swiftSources('empty', 'Hello'))).toEqual(['HelloApp.swift', 'ContentView.swift']);
  });

  it('escapes the app name in Swift strings', () => {
    const view = swiftSources('notes', 'Say "hi" \\(x)')['NotesView.swift'];
    expect(view).toContain('.navigationTitle("Say \\"hi\\" \\\\(x)")');
  });
});

describe('assetCatalog', () => {
  it('has a single 1024px app icon and the accent color', () => {
    const catalog = assetCatalog([255, 128, 0]);
    expect(JSON.parse(catalog['AppIcon.appiconset/Contents.json']).images).toEqual([
      { filename: 'AppIcon.png', idiom: 'universal', platform: 'ios', size: '1024x1024' },
    ]);
    expect(JSON.parse(catalog['AccentColor.colorset/Contents.json']).colors[0].color.components)
      .toEqual({ alpha: '1.000', blue: '0.000', green: '0.502', red: '1.000' });
  });
});

describe('appIconPng', () => {
  const { from, to } = TEMPLATE_COLORS.notes;
  const png = appIconPng(from, to);

  it('is a 1024x1024 RGB PNG without alpha', () => {
    expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
    expect(png.subarray(12, 16).toString('ascii')).toBe('IHDR');
    expect(png.readUInt32BE(16)).toBe(1024);
    expect(png.readUInt32BE(20)).toBe(1024);
    expect(png[24]).toBe(8);
    expect(png[25]).toBe(2);
  });

  it('has valid chunk checksums and pixel data', () => {
    let offset = 8;
    const chunks: string[] = [];
    let idat = Buffer.alloc(0);
    while (offset < png.length) {
      const length = png.readUInt32BE(offset);
      const type = png.subarray(offset + 4, offset + 8);
      const data = png.subarray(offset + 8, offset + 8 + length);
      expect(png.readUInt32BE(offset + 8 + length)).toBe(crc32(Buffer.concat([type, data])));
      chunks.push(type.toString('ascii'));
      if (type.toString('ascii') === 'IDAT') idat = Buffer.concat([idat, data]);
      offset += 12 + length;
    }

    expect(chunks).toEqual(['IHDR', 'IDAT', 'IEND']);
    const raw = zlib.inflateSync(idat);
    expect(raw).toHaveLength(1024 * (1 + 1024 * 3));
    // Top left is the gradient's first color, the center is white
    expect([...raw.subarray(1, 4)]).toEqual([...from]);
    const center = 512 * (1 + 1024 * 3) + 1 + 512 * 3;
    expect([...raw.subarray(center, center + 3)]).toEqual([255, 255, 255]);
  });

  it('computes CRC32 like zlib', () => {
    expect(crc32(Buffer.from('IEND'))).toBe(0xAE_42_60_82);
  });
});
