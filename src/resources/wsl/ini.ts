/**
 * Reads and edits the INI files of WSL: `%USERPROFILE%\.wslconfig` on Windows (wsl-config) and `/etc/wsl.conf` in a
 * distro (wsl-conf). Edits change only the lines of the keys they set or remove: comments, blank lines, other sections
 * and keys Codify doesn't know are kept as they are, and so are the file's line endings.
 *
 * Sections and keys are matched without case. A line starting with `#` or `;` is a comment; a `#` or `;` after a space
 * starts a comment at the end of a line. A value in double quotes is read without them.
 */

export type IniKeyType = 'boolean' | 'number' | 'string';

/** The keys of each section Codify manages, with their type: `{ wsl2: { memory: 'string', processors: 'number' } }` */
export type IniTable = Record<string, Record<string, IniKeyType>>;

export type IniValue = boolean | number | string;

export type IniSections = Record<string, Record<string, IniValue>>;

interface SectionLine {
  kind: 'section';
  name: string;
}

interface KeyLine {
  kind: 'key';
  /** Everything before the key (indentation) */
  indent: string;
  key: string;
  /** The ` = ` between key and value, as written */
  separator: string;
  value: string;
  /** ` # comment` at the end of the line, as written */
  comment: string;
}

interface OtherLine {
  kind: 'other';
}

type ParsedLine = (KeyLine | OtherLine | SectionLine) & { text: string };

const SECTION = /^\s*\[([^\]]+)]\s*(?:[#;].*)?$/;
const KEY = /^(\s*)([^\s#;=[][^=]*?)(\s*=\s*)(.*)$/;

function eol(text: string): string {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

function parseLines(text: string): ParsedLine[] {
  if (text === '') {
    return [];
  }

  return text.split(/\r?\n/).map((line): ParsedLine => {
    const section = line.match(SECTION);
    if (section) {
      return { kind: 'section', name: section[1].trim(), text: line };
    }

    const key = line.match(KEY);
    if (key) {
      const [value, comment] = splitComment(key[4]);
      return { comment, indent: key[1], key: key[2].trim(), kind: 'key', separator: key[3], text: line, value };
    }

    return { kind: 'other', text: line };
  });
}

/** Splits `value # comment` into the value and the comment (with the spaces before it). Quoted values keep # and ; */
function splitComment(rest: string): [string, string] {
  if (rest.startsWith('"')) {
    const end = rest.indexOf('"', 1);
    if (end !== -1) {
      return [rest.slice(0, end + 1), rest.slice(end + 1)];
    }
  }

  const comment = rest.match(/\s+[#;].*$/);
  if (comment && comment.index !== undefined) {
    return [rest.slice(0, comment.index), rest.slice(comment.index)];
  }

  // Trailing spaces aren't part of the value
  const trimmed = rest.trimEnd();
  return [trimmed, rest.slice(trimmed.length)];
}

function unquote(value: string): string {
  return value.length >= 2 && value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value;
}

function sameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** The section each line is in (null before the first section) */
function sectionsOf(lines: ParsedLine[]): Array<null | string> {
  let current: null | string = null;
  return lines.map((line) => {
    if (line.kind === 'section') {
      current = line.name;
    }

    return current;
  });
}

/** Every key of the file as text, by section. Later lines win (WSL reads the file top to bottom). */
export function readIni(text: string): Record<string, Record<string, string>> {
  const lines = parseLines(text);
  const sections = sectionsOf(lines);
  const result: Record<string, Record<string, string>> = {};

  for (const [i, line] of lines.entries()) {
    const section = sections[i];
    if (line.kind !== 'key' || section === null) {
      continue;
    }

    const name = Object.keys(result).find((existing) => sameName(existing, section)) ?? section;
    result[name] ??= {};
    const key = Object.keys(result[name]).find((existing) => sameName(existing, line.key)) ?? line.key;
    result[name][key] = unquote(line.value);
  }

  return result;
}

/** Converts a value of the file to the key's type. A value that isn't of that type is kept as text (it then differs) */
export function parseIniValue(value: string, type: IniKeyType): IniValue {
  if (type === 'boolean') {
    if (/^true$/i.test(value)) return true;
    if (/^false$/i.test(value)) return false;
    return value;
  }

  if (type === 'number') {
    return /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value;
  }

  return value;
}

/** The keys of the table that the file sets, typed and named like the table */
export function readTypedIni(text: string, table: IniTable): IniSections {
  const raw = readIni(text);
  const result: IniSections = {};

  for (const [section, keys] of Object.entries(table)) {
    const fileSection = Object.keys(raw).find((name) => sameName(name, section));
    if (!fileSection) {
      continue;
    }

    for (const [key, type] of Object.entries(keys)) {
      const fileKey = Object.keys(raw[fileSection]).find((name) => sameName(name, key));
      if (fileKey !== undefined) {
        result[section] ??= {};
        result[section][key] = parseIniValue(raw[fileSection][fileKey], type);
      }
    }
  }

  return result;
}

/** A value as written in the file. Text with spaces, quotes or comment characters is quoted */
export function formatIniValue(value: IniValue): string {
  if (typeof value !== 'string') {
    return String(value);
  }

  return /[\s"#,;=]/.test(value) || value === '' ? `"${value}"` : value;
}

/**
 * Sets keys of a section. A key that is already there gets the new value in place (its spelling, spacing and comment
 * are kept); a new key goes after the last key of the section; a missing section is added at the end of the file.
 */
export function setIniValues(text: string, section: string, values: Record<string, IniValue>): string {
  const newline = eol(text);
  const lines = parseLines(text);
  const sections = sectionsOf(lines);
  const output = lines.map((line) => line.text);
  const missing: Array<[string, IniValue]> = [];

  for (const [key, value] of Object.entries(values)) {
    // The last line setting it is the one WSL uses
    const index = lines.findLastIndex((line, i) =>
      line.kind === 'key' && sections[i] !== null && sameName(sections[i]!, section) && sameName(line.key, key));
    if (index === -1) {
      missing.push([key, value]);
      continue;
    }

    const line = lines[index] as KeyLine;
    output[index] = `${line.indent}${line.key}${line.separator}${formatIniValue(value)}${line.comment}`;
  }

  if (missing.length === 0) {
    return output.join(newline);
  }

  const newLines = missing.map(([key, value]) => `${key}=${formatIniValue(value)}`);
  const headerIndex = lines.findLastIndex((line) => line.kind === 'section' && sameName(line.name, section));

  if (headerIndex === -1) {
    // A new section at the end, after a blank line
    while (output.length > 0 && output.at(-1)!.trim() === '') {
      output.pop();
    }

    const block = [...(output.length > 0 ? [''] : []), `[${section}]`, ...newLines];
    return [...output, ...block, ''].join(newline);
  }

  // After the last line of the section that isn't blank
  let insertAt = headerIndex + 1;
  for (let i = headerIndex + 1; i < lines.length && lines[i].kind !== 'section'; i++) {
    if (lines[i].text.trim() !== '') {
      insertAt = i + 1;
    }
  }

  output.splice(insertAt, 0, ...newLines);
  return output.join(newline);
}

/** Removes keys from a section. A section left without any line but blank ones is removed too */
export function removeIniKeys(text: string, section: string, keys: string[]): string {
  const newline = eol(text);
  const lines = parseLines(text);
  const sections = sectionsOf(lines);

  const removed = new Set<number>();
  for (const [i, line] of lines.entries()) {
    if (line.kind === 'key' && sections[i] !== null && sameName(sections[i]!, section) && keys.some((key) => sameName(key, line.key))) {
      removed.add(i);
    }
  }

  if (removed.size === 0) {
    return text;
  }

  // Sections of this name that are now empty
  for (const [i, line] of lines.entries()) {
    if (line.kind !== 'section' || !sameName(line.name, section)) {
      continue;
    }

    let end = i + 1;
    while (end < lines.length && lines[end].kind !== 'section') end++;
    const body = lines.slice(i + 1, end).map((other, offset) => ({ index: i + 1 + offset, other }));
    if (body.every(({ index, other }) => removed.has(index) || other.text.trim() === '')) {
      removed.add(i);
      // The blank lines that separated it from the next section go with it
      for (const { index } of body) removed.add(index);
    }
  }

  const kept = lines.filter((_, i) => !removed.has(i)).map((line) => line.text);
  return kept.join(newline);
}

/** Whether the file has nothing left but blank lines and comments */
export function isEmptyIni(text: string): boolean {
  return parseLines(text).every((line) => line.kind === 'other' && /^\s*(?:[#;].*)?$/.test(line.text));
}

/**
 * Compares a declared section with the file's: only the declared keys (the CLI already left the others out), text
 * without case (WSL reads `8gb` like `8GB`, `NAT` like `nat`).
 */
export function isSameIniSection(desired: unknown, current: unknown): boolean {
  if (!desired || !current || typeof desired !== 'object' || typeof current !== 'object') {
    return desired === current;
  }

  const want = desired as Record<string, IniValue>;
  const have = current as Record<string, IniValue>;
  return Object.keys(want).every((key) => {
    const a = want[key];
    const b = have[key];
    if (typeof a === 'string' && typeof b === 'string') {
      return a.toLowerCase() === b.toLowerCase();
    }

    return a === b;
  });
}
