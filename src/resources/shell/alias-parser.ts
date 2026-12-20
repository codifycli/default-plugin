import { Utils } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';

import { FileUtils } from '../../utils/file-utils.js';

/**
 * Parsing of shell aliases, shared by the alias and aliases resources.
 *
 * Shells quote what `alias` prints differently, so the output is read like the shell would read it:
 *   bash: alias foo='echo '\''hi'\'''        (one line per alias, newlines inside a value are printed as is)
 *   zsh:  foo='echo '\''hi'\'                (no `alias ` prefix, a trailing quote is escaped, not quoted)
 *   zsh:  multi=$'echo a\necho b'            (ANSI-C quoting for values with control characters)
 */

export interface AliasDefinition {
  alias: string;
  value: string;
}

export interface AliasDeclaration extends AliasDefinition {
  /** First and last line (0 based) of the alias statement in the file */
  startLine: number;
  endLine: number;
  /** True when the lines hold nothing but this one alias (and a comment), so they can be deleted safely */
  removable: boolean;
}

interface Word {
  /** The word with quotes and escapes removed */
  text: string;
  /** Index in text of the first unquoted `=`, -1 if none */
  eqIndex: number;
  /** Index in the input right after the word */
  end: number;
}

const WORD_TERMINATORS = new Set([' ', '\t', '\n', ';', '&', '|', '(', ')', '<', '>']);

const ANSI_C_ESCAPES: Record<string, string> = {
  '"': '"',
  '\'': '\'',
  '?': '?',
  '\\': '\\',
  a: '\u0007',
  b: '\b',
  E: '\u001B',
  e: '\u001B',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
};

/** Reads one shell word starting at `start`, removing quotes and escapes like the shell does. */
function readWord(input: string, start: number): Word {
  let text = '';
  let eqIndex = -1;
  let i = start;

  while (i < input.length) {
    const c = input[i];

    if (WORD_TERMINATORS.has(c)) {
      break;
    }

    if (c === '\'') {
      const close = input.indexOf('\'', i + 1);
      const end = close === -1 ? input.length : close;
      text += input.slice(i + 1, end);
      i = end + 1;
      continue;
    }

    if (c === '$' && input[i + 1] === '\'') {
      i += 2;
      while (i < input.length && input[i] !== '\'') {
        if (input[i] === '\\' && i + 1 < input.length) {
          const [decoded, length] = decodeAnsiCEscape(input, i + 1);
          text += decoded;
          i += 1 + length;
        } else {
          text += input[i];
          i++;
        }
      }

      i++;
      continue;
    }

    if (c === '"') {
      i++;
      while (i < input.length && input[i] !== '"') {
        if (input[i] === '\\' && i + 1 < input.length && '$`"\\\n'.includes(input[i + 1])) {
          if (input[i + 1] !== '\n') {
            text += input[i + 1];
          }

          i += 2;
        } else {
          text += input[i];
          i++;
        }
      }

      i++;
      continue;
    }

    if (c === '\\') {
      // A backslash before a new line continues the line
      if (input[i + 1] !== '\n' && i + 1 < input.length) {
        text += input[i + 1];
      }

      i += 2;
      continue;
    }

    if (c === '=' && eqIndex === -1) {
      eqIndex = text.length;
    }

    text += c;
    i++;
  }

  return { end: Math.min(i, input.length), eqIndex, text };
}

/** Decodes the escape after a backslash in $'...'. Returns the text and how many characters were read. */
function decodeAnsiCEscape(input: string, start: number): [string, number] {
  const c = input[start];

  if (c in ANSI_C_ESCAPES) {
    return [ANSI_C_ESCAPES[c], 1];
  }

  const hex = c === 'x' ? /^[\dA-Fa-f]{1,2}/.exec(input.slice(start + 1))
    : c === 'u' ? /^[\dA-Fa-f]{1,4}/.exec(input.slice(start + 1))
      : c === 'U' ? /^[\dA-Fa-f]{1,8}/.exec(input.slice(start + 1))
        : null;
  if (hex) {
    return [String.fromCodePoint(Number.parseInt(hex[0], 16)), 1 + hex[0].length];
  }

  const octal = /^[0-7]{1,3}/.exec(input.slice(start));
  if (octal) {
    return [String.fromCodePoint(Number.parseInt(octal[0], 8)), octal[0].length];
  }

  return [`\\${c}`, 1];
}

function skipBlanks(input: string, start: number): number {
  let i = start;
  while (i < input.length) {
    if (input[i] === ' ' || input[i] === '\t') {
      i++;
    } else if (input[i] === '\\' && input[i + 1] === '\n') {
      i += 2;
    } else {
      break;
    }
  }

  return i;
}

function toDefinition(word: Word): AliasDefinition | null {
  if (word.eqIndex <= 0) {
    return null;
  }

  return { alias: word.text.slice(0, word.eqIndex), value: word.text.slice(word.eqIndex + 1) };
}

/** Parses what `alias` prints in bash or zsh (every alias, or the ones asked for). */
export function parseAliasOutput(output: string): AliasDefinition[] {
  const input = output.replaceAll('\r', '');
  const results: AliasDefinition[] = [];

  let i = 0;
  while (i < input.length) {
    i = skipBlanks(input, i);
    if (input[i] === '\n') {
      i++;
      continue;
    }

    if (input.startsWith('alias ', i)) {
      i = skipBlanks(input, i + 'alias '.length);
      if (input.startsWith('-- ', i)) {
        i = skipBlanks(input, i + 3);
      }
    }

    const word = readWord(input, i);
    const definition = toDefinition(word);
    if (definition) {
      results.push(definition);
    }

    // Each alias ends at the first new line outside of quotes
    const nextLine = input.indexOf('\n', word.end);
    i = nextLine === -1 ? input.length : nextLine + 1;
  }

  return results;
}

/**
 * Finds every alias declared in a shell startup file: `alias name=value`, also with options (`alias -g`, `alias --`),
 * several aliases in one statement and values spread over several lines.
 */
export function findAliasDeclarations(contents: string): AliasDeclaration[] {
  const results: AliasDeclaration[] = [];
  const lineStarts = [0];
  for (let i = 0; i < contents.length; i++) {
    if (contents[i] === '\n') {
      lineStarts.push(i + 1);
    }
  }

  const lineOf = (offset: number) => {
    let line = 0;
    while (line + 1 < lineStarts.length && lineStarts[line + 1] <= offset) {
      line++;
    }

    return line;
  };

  let i = 0;
  while (i < contents.length) {
    const statement = /^[\t ]*alias[\t ]+/.exec(contents.slice(i, contents.indexOf('\n', i) === -1 ? undefined : contents.indexOf('\n', i)));
    if (!statement) {
      const nextLine = contents.indexOf('\n', i);
      i = nextLine === -1 ? contents.length : nextLine + 1;
      continue;
    }

    const startLine = lineOf(i);
    const definitions: AliasDefinition[] = [];

    let j = i + statement[0].length;
    while (j < contents.length) {
      j = skipBlanks(contents, j);
      if (j >= contents.length || contents[j] === '\n' || contents[j] === '#' || WORD_TERMINATORS.has(contents[j])) {
        break;
      }

      const word = readWord(contents, j);
      j = word.end;

      const definition = toDefinition(word);
      if (definition) {
        definitions.push(definition);
      }
    }

    const endLine = lineOf(Math.max(j - 1, i));
    const lineEnd = contents.indexOf('\n', j);
    const rest = contents.slice(j, lineEnd === -1 ? undefined : lineEnd).trim();
    const removable = definitions.length === 1 && (rest === '' || rest.startsWith('#'));

    for (const definition of definitions) {
      results.push({ ...definition, endLine, removable, startLine });
    }

    i = lineEnd === -1 ? contents.length : lineEnd + 1;
  }

  return results;
}

/**
 * Deletes the declaration of an alias from the shell startup files. The declaration with the same value is picked
 * (the value the shell reported), else the only declaration of that name. Returns false when none could be deleted.
 */
export async function removeAliasDeclaration(alias: string, value: string): Promise<boolean> {
  const candidates: Array<{ declaration: AliasDeclaration; file: string }> = [];
  for (const file of Utils.getShellRcFiles()) {
    if (await FileUtils.fileExists(file)) {
      const declarations = findAliasDeclarations(await fs.readFile(file, 'utf8'));
      candidates.push(...declarations
        .filter((d) => d.alias === alias)
        .map((declaration) => ({ declaration, file })));
    }
  }

  const exact = candidates.filter(({ declaration }) => declaration.value === value);
  const toRemove = exact.length > 0 ? exact : (candidates.length === 1 ? candidates : []);
  if (toRemove.length === 0 || toRemove.some(({ declaration }) => !declaration.removable)) {
    return false;
  }

  for (const file of new Set(toRemove.map((r) => r.file))) {
    const lines = (await fs.readFile(file, 'utf8')).split('\n');
    const declarations = toRemove
      .filter((r) => r.file === file)
      .map((r) => r.declaration)
      .sort((a, b) => b.startLine - a.startLine);

    for (const { startLine, endLine } of declarations) {
      lines.splice(startLine, endLine - startLine + 1);
    }

    await fs.writeFile(file, lines.join('\n'), 'utf8');
  }

  return true;
}
