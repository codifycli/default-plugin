import { globSync } from 'glob';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { createResources } from '../plugin-resources.js';
import { invalidSuggestions, resourceJsonSchema, schemaAtPath, takesSuggestions } from './completion-schema.js';

const schemas = new Map(createResources().map((r) => [r.getSettings().id, resourceJsonSchema(r)]));
const root = path.resolve(import.meta.dirname, '../..');

const files = globSync('src/resources/**/completions/*.ts', { cwd: root, posix: true }).sort().map((file) => {
  const name = path.basename(file, '.ts');
  const dot = name.indexOf('.');
  return { file, parameterPath: name.slice(dot + 1).replaceAll('[x]', '[*]'), type: name.slice(0, dot) };
});

describe('Completion files', () => {
  it.each(files)('$type $parameterPath is a field the editor can suggest values for', async ({ file, parameterPath, type }) => {
    const node = schemaAtPath(schemas.get(type) ?? {}, parameterPath);
    expect(node, `${type} has no parameter ${parameterPath} (fields inside an anyOf can't have suggestions)`).not.toBeNull();
    expect(takesSuggestions(node!), `${parameterPath} doesn't take text`).toBe(true);

    // Fixed lists are checked here, fetched ones when they are fetched (scripts/run-completions.ts)
    if (/export default (async )?function/.test(fs.readFileSync(path.join(root, file), 'utf8'))) return;

    const { default: completion } = await import(path.join(root, file)) as { default: { mirrorParameter?: string; ranked?: string[] } };
    if (completion.ranked) {
      expect(completion.ranked.length).toBeGreaterThan(0);
      expect(completion.ranked, 'repeated values').toEqual([...new Set(completion.ranked)]);
      expect(invalidSuggestions(node!, completion.ranked), 'the parameter rejects these').toEqual([]);
    } else if (completion.mirrorParameter) {
      expect(schemaAtPath(schemas.get(type)!, completion.mirrorParameter), completion.mirrorParameter).not.toBeNull();
    }
  });
});
