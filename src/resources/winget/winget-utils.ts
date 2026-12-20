import { inflateRawSync } from 'node:zlib';

/** A winget package id: no spaces or quotes (ids can hold &, !, commas and accents: `Allen&Heath.SQMixPad`) */
export const WINGET_ID_REGEX = /^[^\s"'`$]+$/;

/** winget compares ids without case */
export function isSameWingetId(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

interface WingetExport {
  Sources?: Array<{ Packages?: Array<{ PackageIdentifier?: string }> }>;
}

/**
 * The ids of `winget export --output <file>`: every installed package that winget can match to a source, with its
 * exact id. Packages winget can't match (installed by hand, or from a source that is gone) aren't in it.
 */
export function parseWingetExport(contents: string): string[] {
  const json = JSON.parse(contents.replace(/^\uFEFF/, '')) as WingetExport;
  const ids: string[] = [];
  for (const source of json.Sources ?? []) {
    for (const { PackageIdentifier: id } of source.Packages ?? []) {
      if (id && !ids.some((existing) => isSameWingetId(existing, id))) {
        ids.push(id);
      }
    }
  }

  return ids;
}

/** Installed ids, spelled like the config when they are the same package (so the plan shows the config's spelling) */
export function withDesiredSpelling(installed: string[], desired: string[] | null): string[] {
  return installed.map((id) => desired?.find((wanted) => isSameWingetId(wanted, id)) ?? id);
}

const MAX_32 = 0xFF_FF_FF_FF;

/**
 * Reads one file of a zip archive (winget's source index is an msix, which is a zip64). Only what the index needs:
 * stored or deflated entries, zip64 sizes and offsets.
 */
export function readZipEntry(zip: Buffer, name: string): Buffer {
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4B, 0x05, 0x06]));
  if (eocd === -1) {
    throw new Error('Not a zip file');
  }

  let entries = zip.readUInt16LE(eocd + 10);
  let offset = zip.readUInt32LE(eocd + 16);

  // zip64: the end of central directory record holds 0xFFFF / 0xFFFFFFFF and the real values are in the zip64 record,
  // found through the locator right before it
  const locator = eocd - 20;
  if (locator >= 0 && zip.readUInt32LE(locator) === 0x07_06_4B_50) {
    const eocd64 = Number(zip.readBigUInt64LE(locator + 8));
    if (zip.readUInt32LE(eocd64) !== 0x06_06_4B_50) {
      throw new Error('Malformed zip64 end of central directory');
    }

    entries = Number(zip.readBigUInt64LE(eocd64 + 32));
    offset = Number(zip.readBigUInt64LE(eocd64 + 48));
  }

  for (let i = 0; i < entries; i++) {
    if (zip.readUInt32LE(offset) !== 0x02_01_4B_50) {
      throw new Error('Malformed zip central directory');
    }

    const method = zip.readUInt16LE(offset + 10);
    let compressedSize = zip.readUInt32LE(offset + 20);
    const uncompressedSize = zip.readUInt32LE(offset + 24);
    const nameLength = zip.readUInt16LE(offset + 28);
    const extraLength = zip.readUInt16LE(offset + 30);
    const commentLength = zip.readUInt16LE(offset + 32);
    let localOffset = zip.readUInt32LE(offset + 42);
    const entryName = zip.toString('utf8', offset + 46, offset + 46 + nameLength);

    if (entryName === name) {
      // The zip64 extra field holds, in order, the values that are 0xFFFFFFFF above
      const extra = zip.subarray(offset + 46 + nameLength, offset + 46 + nameLength + extraLength);
      for (let at = 0; at + 4 <= extra.length;) {
        const id = extra.readUInt16LE(at);
        const size = extra.readUInt16LE(at + 2);
        if (id === 0x00_01) {
          let field = at + 4;
          if (uncompressedSize === MAX_32) field += 8;
          if (compressedSize === MAX_32) { compressedSize = Number(extra.readBigUInt64LE(field)); field += 8; }
          if (localOffset === MAX_32) localOffset = Number(extra.readBigUInt64LE(field));
        }

        at += 4 + size;
      }

      const localNameLength = zip.readUInt16LE(localOffset + 26);
      const localExtraLength = zip.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      const data = zip.subarray(start, start + compressedSize);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return inflateRawSync(data);
      throw new Error(`Unsupported zip compression method ${method}`);
    }

    offset += 46 + nameLength + extraLength + commentLength;
  }

  throw new Error(`${name} isn't in the zip file`);
}
