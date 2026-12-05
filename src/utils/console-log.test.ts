import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_DIR = path.resolve(import.meta.dirname, '..');

function sourceFiles(dir = SRC_DIR): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'completions' ? [] : sourceFiles(full);
    return e.name.endsWith('.ts') && !e.name.endsWith('.test.ts') ? [full] : [];
  });
}

describe('Plugin output', () => {
  // Plugin stdout is command output: the CLI hides it unless the apply is verbose or slow. Messages for the user must
  // use Utils.log (stderr, always shown), so a console.log is a message nobody sees.
  it('Uses Utils.log instead of console.log', () => {
    const offenders = sourceFiles()
      .flatMap((file) => fs.readFileSync(file, 'utf8').split('\n')
        .map((line, idx) => ({ file: path.relative(SRC_DIR, file), line: idx + 1, text: line }))
        .filter(({ text }) => /console\.(log|info)\(/.test(text)))
      .map(({ file, line, text }) => `${file}:${line} ${text.trim()}`);

    expect(offenders).toEqual([]);
  });
});
