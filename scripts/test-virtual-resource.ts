/**
 * End to end test of a virtual resource (node, python, lua, ...) on a clean machine, with the real CLI:
 *
 *   npx tsx scripts/test-virtual-resource.ts <type> [version]
 *
 * 1. Plans `{ type, version }` and applies it (-y)
 * 2. Plans again: nothing may change
 * 3. Runs the language's version command in a new interactive shell (what a person gets in a terminal)
 * 4. Unless it was already installed before the apply: destroys it (-y) and plans again, which must want to install it
 *
 * Needs the Codify CLI (CODIFY_BIN, a path to its bin/run.js or an installed `codify`) and the plugin built
 * (npm run build). Installs real software: only run it on a disposable machine (the Test virtual resources workflow).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [type, version] = process.argv.slice(2);
if (!type) {
  console.error('Usage: npx tsx scripts/test-virtual-resource.ts <type> [version]');
  process.exit(2);
}

/** The command that shows the language works, run in the user's shell after the apply */
const CHECKS: Record<string, string> = {
  node: 'node --version', python: 'python3 --version', ruby: 'ruby --version', go: 'go version',
  java: 'java -version', cpp: 'c++ --version', lua: 'lua -v', zig: 'zig version',
  erlang: 'erl -noshell -eval \'io:format("~s~n", [erlang:system_info(otp_release)]), halt().\'',
  elixir: 'elixir --version', gleam: 'gleam --version', kotlin: 'kotlin -version', scala: 'scala -version',
  clojure: 'clojure --version', groovy: 'groovy --version', dart: 'dart --version',
  flutter: 'flutter --version --no-version-check', julia: 'julia --version', haskell: 'ghc --numeric-version',
  perl: 'perl -e \'print $^V, "\\n"\'', crystal: 'crystal --version', nim: 'nim --version',
};

const check = CHECKS[type];
if (!check) {
  console.error(`No check for ${type}. Add one to CHECKS.`);
  process.exit(2);
}

const cli = process.env.CODIFY_BIN ?? 'codify';
const codify = cli.endsWith('.js') ? [process.execPath, cli] : [cli];
const shell = process.env.SHELL ?? '/bin/bash';
const env = { ...process.env, CODIFY_TELEMETRY_DISABLED: '1', DO_NOT_TRACK: '1', CODIFY_DISABLE_UPDATE_NOTIFIER: '1' };

// The plugin is loaded as an ES module from inside the repository: run a copy, like the CLI's plugin cache
const dir = fs.mkdtempSync(path.join(os.tmpdir(), `codify-virtual-${type}-`));
const pluginPath = path.join(dir, 'plugin', 'index.js');
fs.mkdirSync(path.dirname(pluginPath));
fs.copyFileSync(path.resolve('dist/index.js'), pluginPath);

const configPath = path.join(dir, 'codify.jsonc');
fs.writeFileSync(configPath, JSON.stringify([
  { type: 'project', plugins: { default: pluginPath } },
  { type, ...(version ? { version } : {}) },
], null, 2));

function group<T>(title: string, run: () => T): T {
  console.log(`::group::${title}`);
  try {
    return run();
  } finally {
    console.log('::endgroup::');
  }
}

function fail(message: string): never {
  console.log(`::error title=${type}${version ? ` ${version}` : ''}::${message}`);
  process.exit(1);
}

function run(args: string[], title: string, capture = false) {
  return group(title, () => {
    console.log(`$ codify ${args.join(' ')}`);
    const result = spawnSync(codify[0], [...codify.slice(1), ...args], {
      stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'], env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    });
    if (capture) {
      console.log(result.stdout);
    }

    return result;
  });
}

interface PlannedResource { operation: string; resourceType: string; resourceName?: string }

/** What a plan wants to change (operations other than noop) */
function changesOf(title: string): PlannedResource[] {
  const planned = run(['plan', configPath, '-o', 'json'], title, true);
  if (planned.status !== 0) {
    fail(`${title.toLowerCase()} failed (exit code ${planned.status})`);
  }

  // The plan is the JSON array that starts a line; anything printed before it is skipped
  const json = planned.stdout.slice(Math.max(0, planned.stdout.search(/^\[/m)));
  try {
    return (JSON.parse(json) as PlannedResource[]).filter((r) => r.operation.toLowerCase() !== 'noop');
  } catch {
    fail(`${title.toLowerCase()}'s output isn't JSON`);
  }
}

const describe = (rs: PlannedResource[]) => rs.map((r) => `${r.resourceType}${r.resourceName ? `.${r.resourceName}` : ''} (${r.operation})`).join(', ');

console.log(`Testing ${type}${version ? ` ${version}` : ''} on ${os.platform()} with ${shell}`);

const before = changesOf('Plan');
console.log(before.length === 0 ? `${type} is already installed` : `The apply changes ${describe(before)}`);

const applied = run(['apply', configPath, '-y', '--auto-approve-all', '-o', 'plain'], 'Apply');
if (applied.status !== 0) {
  fail(`the apply failed (exit code ${applied.status})`);
}

const after = changesOf('Plan again: nothing should change');
if (after.length > 0) {
  fail(`a second plan still wants to change ${describe(after)}`);
}

const checked = group(`Check: ${check}`, () => spawnSync(shell, ['-ic', check], { stdio: ['ignore', 'inherit', 'inherit'], env }));
if (checked.status !== 0) {
  fail(`\`${check}\` failed in a new shell after the apply (exit code ${checked.status})`);
}

if (before.length === 0) {
  console.log(`${type} was already installed, so nothing was installed and there's nothing to destroy`);
  process.exit(0);
}

if (!version) {
  console.log('No version: a destroy with -y has nothing to match, so it is skipped');
  process.exit(0);
}

const destroyed = run(['destroy', configPath, '-y', '-o', 'plain'], 'Destroy');
if (destroyed.status !== 0) {
  fail(`the destroy failed (exit code ${destroyed.status})`);
}

const again = changesOf('Plan after the destroy: it should install again');
if (again.length === 0) {
  fail('after the destroy, the plan says it is still installed: the destroy removed nothing');
}

console.log(`Passed: installed, nothing left to change, \`${check}\` works, and the destroy removed it`);
