/**
 * Applies a template on this machine and checks the result. Meant for CI runners and throwaway VMs: it really installs
 * everything the template asks for. Never run it on your own computer.
 *
 *   npx tsx scripts/test-template.ts github-projects/langfuse            apply, plan again, run the checks, serve
 *   npx tsx scripts/test-template.ts github-projects/langfuse --dry-run  only print the config and the commands
 *
 * Needs the Codify CLI on PATH (`codify`, or CODIFY_BIN) and the plugin built (`npm run build`, dist/index.js).
 * See scripts/template-tests.ts for test.json.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  type TestOs, checkCommands, checkTest, readBlocks, readTest, serveOn, testConfig, varArgs,
} from './template-tests.js';
import { templateRefOf } from './templates.js';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const name = args.find((a) => !a.startsWith('--'));
if (!name) {
  console.error('Usage: npx tsx scripts/test-template.ts <profile>/<name> [--dry-run]');
  process.exit(2);
}

const ref = templateRefOf(name);
const testOs: TestOs = process.platform === 'darwin' ? 'macOS' : 'linux';
const pluginPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist/index.js');
const codify = process.env.CODIFY_BIN ?? 'codify';

const blocks = readBlocks(ref);
const test = readTest(ref);
const problems = checkTest(test, blocks);
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}

if (!dryRun && !fs.existsSync(pluginPath)) {
  console.error(`${pluginPath} is missing: run npm run build first`);
  process.exit(1);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), `codify-template-test-${ref.name}-`));

// The build is CommonJS, but this repository's package.json says "type": "module", so Node would load dist/index.js
// as an ES module and fail on its first require. Run a copy outside the repository, like the CLI's plugin cache.
const pluginCopy = path.join(dir, 'plugin', 'index.js');
if (!dryRun) {
  fs.mkdirSync(path.dirname(pluginCopy));
  fs.copyFileSync(pluginPath, pluginCopy);
  fs.writeFileSync(path.join(dir, 'plugin', 'package.json'), '{ "type": "commonjs" }\n');
}

const configPath = path.join(dir, 'codify.jsonc');
fs.writeFileSync(configPath, JSON.stringify(testConfig(blocks, test, testOs, pluginCopy), null, 2));

const vars = varArgs(test);
const apply = [codify, 'apply', configPath, '-y', '--auto-approve-all', '-o', 'plain', ...vars];
const plan = [codify, 'plan', configPath, '-o', 'json', ...vars];
const shell = process.env.SHELL ?? '/bin/bash';
// The shell of a new terminal, so what the template added to the shell's startup files is loaded: Terminal.app opens
// login shells (.zprofile and .zshrc), terminals on Linux open non-login ones (.bashrc only)
const shellFlags = testOs === 'macOS' ? '-ilc' : '-ic';
const serve = serveOn(test, testOs);

if (dryRun) {
  console.log(fs.readFileSync(configPath, 'utf8'));
  console.log(`\n${apply.join(' ')}\n${plan.join(' ')}`);
  for (const check of checkCommands(test, testOs)) console.log(`${shell} ${shellFlags} '${check}'`);
  if (serve) console.log(`${shell} ${shellFlags} '${serve.command}', then wait for ${serve.url} (${serve.timeoutMinutes ?? 15} minutes)`);
  process.exit(0);
}

function group<T>(title: string, run: () => T): T {
  console.log(`::group::${title}`);
  try {
    return run();
  } finally {
    console.log('::endgroup::');
  }
}

function fail(message: string): never {
  console.log(`::error::${ref.profile}/${ref.name} on ${testOs}: ${message}`);
  process.exit(1);
}

// Nothing may ask: stdin is closed, and every variable has an answer (checkTest)
const env = { ...process.env, CI: 'true', CODIFY_TELEMETRY_DISABLED: '1', CODIFY_DISABLE_TEMPLATE_STATS: '1', DO_NOT_TRACK: '1' };

const applied = group(`Apply @${ref.profile}/${ref.name}`, () =>
  spawnSync(apply[0], apply.slice(1), { stdio: ['ignore', 'inherit', 'inherit'], env }));
if (applied.status !== 0) fail(`the apply failed (exit code ${applied.status})`);

// A second plan has nothing to do, or the template's conditions don't match what the apply left behind
const planned = group('Plan again: nothing should change', () =>
  spawnSync(plan[0], plan.slice(1), { stdio: ['ignore', 'pipe', 'inherit'], env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
if (planned.status !== 0) fail(`the second plan failed (exit code ${planned.status})`);

// The plan is the JSON array that starts a line; anything printed before it is skipped
const json = planned.stdout.slice(Math.max(0, planned.stdout.search(/^\[/m)));
let resources: Array<{ operation?: string; resourceType?: string; resourceName?: string }>;
try {
  resources = JSON.parse(json);
} catch {
  console.log(planned.stdout);
  fail('the second plan\'s output isn\'t JSON');
}

const changes = resources.filter((r) => r.operation && r.operation.toLowerCase() !== 'noop');
if (changes.length > 0) {
  console.log(JSON.stringify(changes, null, 2));
  fail(`a second plan still wants to change ${changes.map((r) => `${r.resourceType}${r.resourceName ? `.${r.resourceName}` : ''} (${r.operation})`).join(', ')}`);
}

// A new terminal of the user's doesn't have what CI tools export: actions/setup-node sets npm_config_prefix, and nvm
// refuses to load while it's set, which leaves the runner's Node.js on PATH instead of the one the template installed.
// Tools also behave differently on CI: turbo holds back each task's output until it ends when GITHUB_ACTIONS is set.
const CI_ONLY = new Set(['npm_config_prefix', 'ci', 'github_actions']);
const checkEnv = Object.fromEntries(Object.entries(env).filter(([key]) => !CI_ONLY.has(key.toLowerCase())));

for (const [index, check] of checkCommands(test, testOs).entries()) {
  const checked = group(`Check ${index + 1}`, () => spawnSync(shell, [shellFlags, check], { stdio: ['ignore', 'inherit', 'inherit'], env: checkEnv }));
  if (checked.status !== 0) {
    // Usually a tool that isn't on PATH in a new terminal: show which startup files set it up
    group('Shell startup files', () => spawnSync('sh', ['-c',
      'for f in ~/.bashrc ~/.bash_profile ~/.bash_login ~/.profile ~/.zshrc ~/.zprofile ~/.zshenv; do [ -f "$f" ] && { echo "== $f"; grep -n -v "^[[:space:]]*#" "$f" | grep -v "^[0-9]*:[[:space:]]*$" | tail -n 40; }; done',
    ], { stdio: ['ignore', 'inherit', 'inherit'] }));
    fail(`check ${index + 1} failed (exit code ${checked.status}): ${check}`);
  }
}

if (serve) await serveAndWait(serve.command, serve.url, serve.timeoutMinutes ?? 15);

console.log(`@${ref.profile}/${ref.name} passed on ${testOs}`);
// A process the dev server started outside its group (a file watcher, a browser opener) mustn't keep the job running
process.exit(0);

/**
 * Stops a process group: SIGTERM, then SIGKILL for what is still running 10 seconds later (dev servers whose
 * watcher processes ignore SIGTERM, like Vite's type checker, otherwise keep the job running until it times out).
 */
async function stopGroup(pid: number, exited: () => boolean): Promise<void> {
  const signal = (name: NodeJS.Signals) => {
    try {
      process.kill(-pid, name);
    } catch {
      // Already gone
    }
  };

  signal('SIGTERM');
  for (let waited = 0; waited < 10_000 && !exited(); waited += 500) {
    await new Promise((resolve) => { setTimeout(resolve, 500); });
  }

  signal('SIGKILL');
}

/**
 * Starts the project like the user would in a new terminal and waits until the URL answers. Prints progress and the
 * last lines of its output every minute, and stops as soon as the command exits.
 */
async function serveAndWait(command: string, url: string, timeoutMinutes: number): Promise<void> {
  const logPath = path.join(dir, 'serve.log');
  const out = fs.openSync(logPath, 'a');
  // Its own process group, so the dev server and everything it started can be stopped together
  const child = spawn(shell, [shellFlags, command], { stdio: ['ignore', out, out], env: checkEnv, detached: true });
  let exit: string | undefined;
  child.on('exit', (code, signal) => { exit = signal ?? String(code); });

  const tail = (lines: number) => fs.readFileSync(logPath, 'utf8').replaceAll(/\x1B\[[\d;?]*[A-Za-z]/g, '').trimEnd().split('\n').slice(-lines).join('\n');
  const started = Date.now();
  const minutes = () => Math.floor((Date.now() - started) / 60_000);
  let reported = 0;
  let answered = false;

  console.log(`::group::Serve: ${command}, waiting for ${url}`);
  while (Date.now() - started < timeoutMinutes * 60_000 && exit === undefined) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (response.ok) {
        answered = true;
        break;
      }
    } catch {
      // Not listening yet
    }

    if (minutes() > reported) {
      reported = minutes();
      console.log(`${reported} min: no answer yet. Last lines:\n${tail(5)}\n`);
    }

    await new Promise((resolve) => { setTimeout(resolve, 5000); });
  }
  console.log('::endgroup::');

  if (exit === undefined) {
    await stopGroup(child.pid!, () => exit !== undefined);
  }

  if (!answered) {
    group(`Output of ${command}`, () => console.log(tail(200)));
    fail(exit === undefined
      ? `${url} didn't answer within ${timeoutMinutes} minutes of "${command}"`
      : `"${command}" exited (${exit}) before ${url} answered`);
  }

  console.log(`${url} answered ${Math.round((Date.now() - started) / 1000)}s after "${command}" started`);
}
