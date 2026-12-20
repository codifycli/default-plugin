import fs from 'node:fs';
import path from 'node:path';

import { type TemplateRef, TEMPLATES_DIR, listTemplates, parseJsonc, templateRefOf } from './templates.js';

/**
 * End to end tests of the templates: apply a template's codify.jsonc on a clean machine with the plugin of this
 * repository, check that a second plan has nothing left to do, then run the template's own check (start the project,
 * call its health endpoint). Run by .github/workflows/test-templates.yaml through scripts/test-template.ts.
 *
 * A template is tested when its folder has a test.json:
 *   {
 *     "os": ["linux", "macOS"],                       where to test it (default: both)
 *     "variables": { "projectDirectory": "~/x" },     an answer for every variable (the run can't ask)
 *     "skip": { "macOS": ["docker", "action.x"] },    blocks left out on an OS (GitHub's macOS runners have no Docker)
 *     "check": { "all": "...", "linux": "..." },      shell commands run after the apply, in a new terminal's shell
 *     "serve": {                                      start the project and wait until a URL answers
 *       "command": "cd ~/x && pnpm run dev",
 *       "url": "http://localhost:3000/api/health",
 *       "os": ["linux"],                              default: every OS the template is tested on
 *       "timeoutMinutes": 20                          default: 15
 *     },
 *     "timeoutMinutes": 90
 *   }
 */

export type TestOs = 'linux' | 'macOS';

export interface ServeTest {
  command: string;
  url: string;
  os?: TestOs[];
  timeoutMinutes?: number;
}

export interface TemplateTest {
  os?: TestOs[];
  variables?: Record<string, boolean | number | string | string[]>;
  skip?: Partial<Record<TestOs, string[]>>;
  check?: Partial<Record<'all' | TestOs, string>>;
  serve?: ServeTest;
  timeoutMinutes?: number;
}

const TEST_KEYS = new Set(['$schema', 'os', 'variables', 'skip', 'check', 'serve', 'timeoutMinutes']);
const SERVE_KEYS = new Set(['command', 'url', 'os', 'timeoutMinutes']);
const OSES: TestOs[] = ['linux', 'macOS'];

type Block = Record<string, unknown> & { type: string };

export function testFile(ref: TemplateRef): string {
  return path.join(TEMPLATES_DIR, ref.profile, ref.name, 'test.json');
}

export function hasTest(ref: TemplateRef): boolean {
  return fs.existsSync(testFile(ref));
}

export function readTest(ref: TemplateRef): TemplateTest {
  return JSON.parse(fs.readFileSync(testFile(ref), 'utf8')) as TemplateTest;
}

export function readBlocks(ref: TemplateRef): Block[] {
  return parseJsonc(fs.readFileSync(path.join(TEMPLATES_DIR, ref.profile, ref.name, 'codify.jsonc'), 'utf8')) as Block[];
}

/** The id the CLI gives a block, as dependsOn and the skip lists use it: `type`, or `type.name` when it's named. */
export function blockId(block: Block): string {
  return typeof block.name === 'string' && block.type !== 'variable' ? `${block.type}.${block.name}` : block.type;
}

/** Problems with a template's test.json. Empty when it's fine. */
export function checkTest(test: TemplateTest, blocks: Block[]): string[] {
  const problems: string[] = [];
  for (const key of Object.keys(test)) {
    if (!TEST_KEYS.has(key)) problems.push(`test.json: unknown key "${key}"`);
  }

  if (test.os !== undefined && (!Array.isArray(test.os) || test.os.length === 0 || test.os.some((o) => !OSES.includes(o)))) {
    problems.push('test.json: os must be a list of "linux" and/or "macOS"');
  }

  // The run has no terminal, so a question without an answer would wait forever
  const variables = blocks.filter((b) => b.type === 'variable').map((b) => b.name as string);
  for (const name of variables) {
    if (test.variables?.[name] === undefined) problems.push(`test.json: no answer for the variable "${name}"`);
  }

  for (const name of Object.keys(test.variables ?? {})) {
    if (!name.includes('.') && !variables.includes(name)) problems.push(`test.json: the template has no variable "${name}"`);
  }

  const ids = new Set(blocks.map((b) => blockId(b)));
  for (const [os, skipped] of Object.entries(test.skip ?? {})) {
    if (!OSES.includes(os as TestOs)) problems.push(`test.json: skip has an unknown OS "${os}"`);
    for (const id of skipped ?? []) {
      if (!ids.has(id)) problems.push(`test.json: skip.${os} names "${id}", which isn't a block of the template`);
    }
  }

  for (const key of Object.keys(test.check ?? {})) {
    if (key !== 'all' && !OSES.includes(key as TestOs)) problems.push(`test.json: check has an unknown key "${key}"`);
  }

  if (test.serve !== undefined) {
    for (const key of Object.keys(test.serve)) {
      if (!SERVE_KEYS.has(key)) problems.push(`test.json: serve has an unknown key "${key}"`);
    }
    if (typeof test.serve.command !== 'string' || !test.serve.command.trim()) problems.push('test.json: serve.command is required');
    if (typeof test.serve.url !== 'string' || !/^https?:\/\//.test(test.serve.url)) problems.push('test.json: serve.url must be an http(s) URL');
    if (test.serve.os !== undefined && (!Array.isArray(test.serve.os) || test.serve.os.some((o) => !OSES.includes(o)))) {
      problems.push('test.json: serve.os must be a list of "linux" and/or "macOS"');
    }
  }

  return problems;
}

/**
 * The config the test applies on an OS: the template's blocks without the ones skipped there (and without the
 * dependsOn entries pointing at them), after a project block that loads the plugin of this repository.
 */
export function testConfig(blocks: Block[], test: TemplateTest, os: TestOs, pluginPath: string): Block[] {
  const skipped = new Set(test.skip?.[os] ?? []);
  const kept = blocks
    .filter((b) => !skipped.has(blockId(b)))
    .map((b) => (Array.isArray(b.dependsOn)
      ? { ...b, dependsOn: (b.dependsOn as string[]).filter((d) => !skipped.has(d)) }
      : b));

  return [{ type: 'project', plugins: { default: pluginPath } }, ...kept];
}

/** The `--var name=value` arguments for the answers of test.json. */
export function varArgs(test: TemplateTest): string[] {
  return Object.entries(test.variables ?? {}).flatMap(([name, value]) =>
    ['--var', `${name}=${Array.isArray(value) ? value.join(',') : String(value)}`]);
}

/** The shell commands to run after the apply on an OS. */
export function checkCommands(test: TemplateTest, os: TestOs): string[] {
  return [test.check?.all, test.check?.[os]].filter((c): c is string => Boolean(c));
}

/** The project to start and the URL to wait for on an OS, if any. */
export function serveOn(test: TemplateTest, os: TestOs): ServeTest | undefined {
  return test.serve && (test.serve.os ?? OSES).includes(os) ? test.serve : undefined;
}

export interface MatrixEntry {
  template: string;
  os: TestOs;
  runner: string;
  timeout: number;
}

const RUNNERS: Record<TestOs, string> = { linux: 'ubuntu-latest', macOS: 'macos-latest' };

/**
 * The jobs to run: one per template and OS. `args` names templates (empty: every template with a test.json).
 * `changedFiles` limits it to templates with a changed file (pull requests).
 */
/**
 * The template a test run names. Like templateRefOf, except that a bare name (`openwhispr`) is looked up in every
 * profile when codify has no template of that name, so `/test-templates openwhispr` finds github-projects/openwhispr.
 */
export function testRefOf(arg: string, templates: TemplateRef[] = listTemplates()): TemplateRef {
  const ref = templateRefOf(arg);
  const bare = !arg.trim().replace(/^(\.\/)?templates\//, '').replace(/^@/, '').includes('/');
  if (!bare || templates.some((t) => t.profile === ref.profile && t.name === ref.name)) return ref;

  const matches = templates.filter((t) => t.name === ref.name);
  if (matches.length > 1) {
    throw new Error(`"${arg}" is in several profiles (${matches.map((t) => `${t.profile}/${t.name}`).join(', ')}): name the profile`);
  }
  return matches[0] ?? ref;
}

export function testMatrix(args: string[], changedFiles?: string[], oses: TestOs[] = OSES): MatrixEntry[] {
  let refs = args.length > 0 ? args.map((a) => testRefOf(a)) : listTemplates().filter((r) => hasTest(r));
  if (changedFiles) {
    refs = refs.filter((r) => changedFiles.some((f) => f.startsWith(`templates/${r.profile}/${r.name}/`)));
  }

  return refs.flatMap((ref) => {
    if (!hasTest(ref)) throw new Error(`templates/${ref.profile}/${ref.name} has no test.json`);
    const test = readTest(ref);
    return (test.os ?? OSES)
      .filter((os) => oses.includes(os))
      .map((os) => ({ template: `${ref.profile}/${ref.name}`, os, runner: RUNNERS[os], timeout: test.timeoutMinutes ?? 90 }));
  });
}
