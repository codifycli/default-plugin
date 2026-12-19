import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { shellArg, shellArgs } from './shell-escape.js';

const SRC = path.resolve(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [full] : [];
  });
}

describe('shellArg', () => {
  it('quotes a value as one argument', () => {
    expect(shellArg('jq')).toBe(`'jq'`);
    expect(shellArg(`it's`)).toBe(`'it'\\''s'`);
    expect(shellArg('$(id); rm -rf ~')).toBe(`'$(id); rm -rf ~'`);
    expect(shellArg(3)).toBe(`'3'`);
    expect(shellArgs(['a b', 'c'])).toBe(`'a b' 'c'`);
  });
});

describe('spawned commands', () => {
  // `"${value}"` still runs $(...) and backticks inside the value, and `'${value}'` breaks out on a single quote.
  // Values from configs and templates go through shellArg() instead.
  it('do not wrap interpolated values in quotes', () => {
    const offenders: string[] = [];

    for (const file of sourceFiles(SRC)) {
      const source = fs.readFileSync(file, 'utf8');
      const commands = source.matchAll(/(?:spawn|spawnSafe|codifySpawn)\(\s*`([^`]*)`/g);
      for (const [, command] of commands) {
        // Module constants (UPPER_CASE) are fine.
        if (/["']\$\{(?!shellArg|[A-Z][\dA-Z_]*\})/.test(command)) {
          offenders.push(`${path.relative(SRC, file)}: ${command.trim().slice(0, 120)}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });
});
