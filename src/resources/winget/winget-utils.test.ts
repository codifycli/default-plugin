import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import { WINGET_ID_REGEX, isSameWingetId, parseWingetExport, readZipEntry, withDesiredSpelling } from './winget-utils.js';

const EXPORT = `\uFEFF{
  "$schema" : "https://aka.ms/winget-packages.schema.2.0.json",
  "CreationDate" : "2026-12-20T10:00:00.000-00:00",
  "Sources" : [
    {
      "Packages" : [
        { "PackageIdentifier" : "Git.Git" },
        { "PackageIdentifier" : "Microsoft.VisualStudioCode" }
      ],
      "SourceDetails" : { "Argument" : "https://cdn.winget.microsoft.com/cache", "Identifier" : "Microsoft.Winget.Source_8wekyb3d8bbwe", "Name" : "winget", "Type" : "Microsoft.PreIndexed.Package" }
    },
    {
      "Packages" : [ { "PackageIdentifier" : "9NBLGGH4NNS1" }, { "PackageIdentifier" : "git.git" } ],
      "SourceDetails" : { "Name" : "msstore" }
    }
  ],
  "WinGetVersion" : "1.9.25200"
}`;

describe('parseWingetExport', () => {
  it('returns the ids of every source once, with a byte order mark', () => {
    expect(parseWingetExport(EXPORT)).toEqual(['Git.Git', 'Microsoft.VisualStudioCode', '9NBLGGH4NNS1']);
  });

  it('handles an export without packages', () => {
    expect(parseWingetExport('{ "Sources": [] }')).toEqual([]);
    expect(parseWingetExport('{}')).toEqual([]);
  });

  it('throws on something that isn\'t JSON', () => {
    expect(() => parseWingetExport('Failed in attempting to update the source')).toThrow();
  });
});

describe('ids', () => {
  it('compares without case', () => {
    expect(isSameWingetId('git.git', 'Git.Git')).toBe(true);
    expect(isSameWingetId('Git.Git', 'Git.LFS')).toBe(false);
  });

  it('keeps the config\'s spelling', () => {
    expect(withDesiredSpelling(['Git.Git', 'Mozilla.Firefox'], ['git.git'])).toEqual(['git.git', 'Mozilla.Firefox']);
    expect(withDesiredSpelling(['Git.Git'], null)).toEqual(['Git.Git']);
  });

  it('accepts real ids and refuses spaces and quotes', () => {
    for (const id of ['Git.Git', 'Python.Python.3.12', 'Allen&Heath.SQMixPad', 'IDMComputerSolutions,Inc.UltraEdit', 'DaniRodríguez.Cartero', '9NBLGGH4NNS1']) {
      expect(WINGET_ID_REGEX.test(id), id).toBe(true);
    }

    for (const id of ['Git Git', 'Git.Git\'; rm', '"Git"', '$env:PATH']) {
      expect(WINGET_ID_REGEX.test(id), id).toBe(false);
    }
  });
});

/** A zip with the given files, deflated or stored, like an msix */
function zip(files: Array<{ data: Buffer; deflate: boolean; name: string }>, zip64 = false): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const data = file.deflate ? deflateRawSync(file.data) : file.data;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04_03_4B_50, 0);
    local.writeUInt16LE(file.deflate ? 8 : 0, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02_01_4B_50, 0);
    central.writeUInt16LE(file.deflate ? 8 : 0, 10);
    central.writeUInt16LE(name.length, 28);
    if (zip64) {
      // Sizes and offset in the zip64 extra field (uncompressed, compressed, offset)
      central.writeUInt32LE(0xFF_FF_FF_FF, 20);
      central.writeUInt32LE(0xFF_FF_FF_FF, 24);
      central.writeUInt32LE(0xFF_FF_FF_FF, 42);
      const extra = Buffer.alloc(28);
      extra.writeUInt16LE(0x00_01, 0);
      extra.writeUInt16LE(24, 2);
      extra.writeBigUInt64LE(BigInt(file.data.length), 4);
      extra.writeBigUInt64LE(BigInt(data.length), 12);
      extra.writeBigUInt64LE(BigInt(offset), 20);
      central.writeUInt16LE(extra.length, 30);
      centrals.push(central, name, extra);
    } else {
      central.writeUInt32LE(data.length, 20);
      central.writeUInt32LE(file.data.length, 24);
      central.writeUInt32LE(offset, 42);
      centrals.push(central, name);
    }

    offset += 30 + name.length + data.length;
  }

  const directory = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06_05_4B_50, 0);
  eocd.writeUInt16LE(zip64 ? 0xFF_FF : files.length, 8);
  eocd.writeUInt16LE(zip64 ? 0xFF_FF : files.length, 10);
  eocd.writeUInt32LE(directory.length, 12);
  eocd.writeUInt32LE(zip64 ? 0xFF_FF_FF_FF : offset, 16);
  if (!zip64) {
    return Buffer.concat([...locals, directory, eocd]);
  }

  const eocd64 = Buffer.alloc(56);
  eocd64.writeUInt32LE(0x06_06_4B_50, 0);
  eocd64.writeBigUInt64LE(BigInt(files.length), 24);
  eocd64.writeBigUInt64LE(BigInt(files.length), 32);
  eocd64.writeBigUInt64LE(BigInt(directory.length), 40);
  eocd64.writeBigUInt64LE(BigInt(offset), 48);
  const locator = Buffer.alloc(20);
  locator.writeUInt32LE(0x07_06_4B_50, 0);
  locator.writeBigUInt64LE(BigInt(offset + directory.length), 8);
  return Buffer.concat([...locals, directory, eocd64, locator, eocd]);
}

describe('readZipEntry', () => {
  const archive = zip([
    { data: Buffer.from('<Package/>'), deflate: false, name: 'AppxManifest.xml' },
    { data: Buffer.from('SQLite format 3\0'.repeat(100)), deflate: true, name: 'Public/index.db' },
  ]);

  it('reads a deflated entry', () => {
    expect(readZipEntry(archive, 'Public/index.db').toString()).toBe('SQLite format 3\0'.repeat(100));
  });

  it('reads a stored entry', () => {
    expect(readZipEntry(archive, 'AppxManifest.xml').toString()).toBe('<Package/>');
  });

  it('reads a zip64 archive (msix files are zip64)', () => {
    const archive64 = zip([
      { data: Buffer.from('<Package/>'), deflate: false, name: 'AppxManifest.xml' },
      { data: Buffer.from('index'.repeat(50)), deflate: true, name: 'Public/index.db' },
    ], true);
    expect(readZipEntry(archive64, 'Public/index.db').toString()).toBe('index'.repeat(50));
    expect(readZipEntry(archive64, 'AppxManifest.xml').toString()).toBe('<Package/>');
  });

  it('throws for a missing entry or a file that isn\'t a zip', () => {
    expect(() => readZipEntry(archive, 'nope')).toThrow('isn\'t in the zip file');
    expect(() => readZipEntry(Buffer.from('hello'), 'x')).toThrow('Not a zip file');
  });
});
