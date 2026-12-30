import { describe, expect, it } from 'vitest';

import { blockId, checkTest, hasTest, readBlocks, readTest, serveOn, testConfig, testMatrix, testRefOf, varArgs } from '../scripts/template-tests.js';
import { listTemplates } from '../scripts/templates.js';

const blocks = [
  { type: 'variable', name: 'dir', valueType: 'directory', default: '~/x' },
  { type: 'docker' },
  { type: 'action', name: 'up', action: 'docker compose up -d', dependsOn: ['docker'] },
  { type: 'action', name: 'seed', action: 'pnpm seed', dependsOn: ['action.up', 'nvm'] },
  { type: 'notice', name: 'ready', message: 'Ready' },
];

describe('template tests', () => {
  it('names blocks like the CLI', () => {
    expect(blocks.map((b) => blockId(b))).toEqual(['variable', 'docker', 'action.up', 'action.seed', 'notice.ready']);
  });

  it('leaves out skipped blocks and the dependsOn entries that point at them', () => {
    const config = testConfig(blocks, { skip: { macOS: ['docker', 'action.up'] } }, 'macOS', '/repo/dist/index.js');
    expect(config[0]).toEqual({ type: 'project', plugins: { default: '/repo/dist/index.js' } });
    expect(config.map((b) => blockId(b))).toEqual(['project', 'variable', 'action.seed', 'notice.ready']);
    expect(config.find((b) => b.name === 'seed')?.dependsOn).toEqual(['nvm']);
  });

  it('keeps every block on an OS without skips', () => {
    expect(testConfig(blocks, { skip: { macOS: ['docker'] } }, 'linux', '/p')).toHaveLength(blocks.length + 1);
  });

  it('requires an answer for every variable, since the run cannot ask', () => {
    expect(checkTest({}, blocks)).toEqual(['test.json: no answer for the variable "dir"']);
    expect(checkTest({ variables: { dir: '~/x' } }, blocks)).toEqual([]);
  });

  it('reports variables, skips and keys that do not exist', () => {
    expect(checkTest({ variables: { dir: '~/x', other: 1, 'github.gitName': 'Ada' }, skip: { macOS: ['action.nope'] }, nope: 1 } as never, blocks)).toEqual([
      'test.json: unknown key "nope"',
      'test.json: the template has no variable "other"',
      'test.json: skip.macOS names "action.nope", which isn\'t a block of the template',
    ]);
  });

  it('checks the serve step and picks it per OS', () => {
    const serve = { command: 'pnpm run dev', url: 'http://localhost:3000/health', os: ['linux' as const] };
    expect(checkTest({ variables: { dir: '~/x' }, serve }, blocks)).toEqual([]);
    expect(checkTest({ variables: { dir: '~/x' }, serve: { command: '', url: 'localhost:3000' } }, blocks)).toEqual([
      'test.json: serve.command is required',
      'test.json: serve.url must be an http(s) URL',
    ]);
    expect(serveOn({ serve }, 'linux')).toBe(serve);
    expect(serveOn({ serve }, 'macOS')).toBeUndefined();
    expect(serveOn({ serve: { ...serve, os: undefined } }, 'macOS')).toBeDefined();
  });

  it('passes the answers as --var', () => {
    expect(varArgs({ variables: { dir: '~/x', seed: true, langs: ['go', 'rust'] } }))
      .toEqual(['--var', 'dir=~/x', '--var', 'seed=true', '--var', 'langs=go,rust']);
  });

  it('finds a bare name in any profile when codify has no such template', () => {
    const templates = [
      { profile: 'codify', name: 'nodejs' },
      { profile: 'github-projects', name: 'langfuse' },
      { profile: 'codify', name: 'both' },
      { profile: 'github-projects', name: 'both' },
      { profile: 'a', name: 'twice' },
      { profile: 'b', name: 'twice' },
    ];
    expect(testRefOf('langfuse', templates)).toEqual({ profile: 'github-projects', name: 'langfuse' });
    expect(testRefOf('nodejs', templates)).toEqual({ profile: 'codify', name: 'nodejs' });
    expect(testRefOf('both', templates)).toEqual({ profile: 'codify', name: 'both' });
    expect(testRefOf('@github-projects/both', templates)).toEqual({ profile: 'github-projects', name: 'both' });
    expect(() => testRefOf('twice', templates)).toThrow(/several profiles/);
    expect(testRefOf('missing', templates)).toEqual({ profile: 'codify', name: 'missing' });
  });

  it('runs a job per template and OS', () => {
    const matrix = testMatrix([], undefined);
    for (const entry of matrix) {
      expect(['ubuntu-latest', 'macos-latest']).toContain(entry.runner);
    }

    expect(testMatrix([], ['README.md'])).toEqual([]);
  });

  describe.each(listTemplates().filter((r) => hasTest(r)))('$profile/$name test.json', (ref) => {
    it('is valid', () => {
      expect(checkTest(readTest(ref), readBlocks(ref))).toEqual([]);
    });
  });
});
