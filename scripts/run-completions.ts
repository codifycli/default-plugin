/**
 * Fetches auto-complete values for resource parameters and writes them to the registry's
 * `resource_parameter_completions` (D1, through the Codify API's /v1/registry/completions), which the Codify Editor,
 * the CLI and the agent read. Only lists that changed are written.
 *
 * Runs straight from source (no build step). It is executed by
 * .github/workflows/completions.yml on a schedule, and can be run locally with --dry-run.
 *
 *   tsx scripts/run-completions.ts --dry-run                      # fetch everything for this OS, write nothing
 *   tsx scripts/run-completions.ts --dry-run --only homebrew      # only scripts whose file name contains "homebrew"
 *   tsx scripts/run-completions.ts --runner linux --channel beta,production
 *
 * Every file in src/resources/** /completions/*.ts is a completion script:
 *   - The file name encodes the resource type and the JSONPath of the parameter:
 *     `<resource-type>.<jsonpath>.ts`, with `[x]` standing for the `[*]` array wildcard.
 *   - The default export is either an async function returning string[] (a fetch completion),
 *     or byPopularity(values) from src/utils/completions.ts when the values are listed most used first,
 *     or byPopularity([...]) itself for a fixed list, or `{ mirrorParameter: '$.other' }` (a mirror completion, served
 *     client side).
 *   - Version parameters that declare `versions` (plugin-core) get their keywords (current, latest, lts) added here,
 *     from the resource's settings, so the scripts only return releases. A version parameter without a script gets a
 *     completion with only its keywords.
 *   - Values that break the parameter's own pattern are dropped: picking one would only fail validation.
 *   - An optional `export const runner = 'macos'` runs the script on the macOS job instead of
 *     the Linux one, for completions that need a macOS only CLI (xcrun, xcodes, ...).
 *
 * With --prune (full runs on main) stored lists that no longer have a script are deleted, ex: of a renamed parameter.
 *
 * Sources fail all the time, so requests are retried (src/utils/retrying-fetch.ts) and a parameter whose source is
 * down keeps its stored values. That is a warning: the run only fails when a source failed MAX_FAILED_RUNS full runs in
 * a row (counted in the --failures file, which the workflow keeps between runs), when a script or a write is broken.
 */
import 'dotenv/config';

import { globSync } from 'glob';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import * as url from 'node:url';

import { ParsedParameterSetting, ParsedResourceSettings } from '@codifycli/plugin-core';

import { createResources } from '../src/plugin-resources.js';
import { invalidSuggestions, isLeftoverCompletion, JsonSchemaNode, resourceJsonSchema, schemaAtPath } from '../src/utils/completion-schema.js';
import type { RankedCompletions } from '../src/utils/completions.js';
import { retryingFetch } from '../src/utils/retrying-fetch.js';

const RUNNERS = ['linux', 'macos'] as const;
type Runner = typeof RUNNERS[number];

const CHANNELS = ['beta', 'production'] as const;
type Channel = typeof CHANNELS[number];

// A write that fails is tried again after 10 and 20 seconds
const WRITE_ATTEMPTS = 3;
const WRITE_RETRY_DELAY_MS = 10_000;
const MAX_FAILED_RUNS = 3;
const FETCH_CONCURRENCY = 8;
const FETCH_TIMEOUT_MS = 10 * 60 * 1000;

const repoRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');

interface CompletionModule {
  file: string;
  resourceType: string;
  parameterPath: string;
  runner: Runner;
  kind: 'fetch' | 'mirror';
  fetch?: () => Promise<string[] | RankedCompletions>;
  mirrorParameter?: string;
  schema?: JsonSchemaNode;
}

type FetchResult =
  | { module: CompletionModule; ok: true; values?: string[]; ranked?: boolean }
  | { module: CompletionModule; ok: false; error: string };

// ---------------------------------------------------------------------------
// Arguments
// ---------------------------------------------------------------------------

const { values: args } = parseArgs({
  options: {
    runner: { type: 'string' },
    channel: { type: 'string' },
    only: { type: 'string' },
    failures: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    prune: { type: 'boolean', default: false },
  },
});

const runner = (args.runner ?? (process.platform === 'darwin' ? 'macos' : 'linux')) as Runner;
if (!RUNNERS.includes(runner)) {
  fail(`--runner must be one of ${RUNNERS.join(', ')}, got "${args.runner}"`);
}

const dryRun = args['dry-run'] === true;
const channels = (args.channel ?? '').split(',').map((c) => c.trim()).filter(Boolean) as Channel[];
for (const c of channels) {
  if (!CHANNELS.includes(c)) {
    fail(`--channel must be a comma separated list of ${CHANNELS.join(', ')}, got "${c}"`);
  }
}

if (args.prune && (dryRun || args.only)) {
  fail('--prune only works on full runs, without --dry-run or --only');
}

if (!dryRun && channels.length === 0) {
  fail('Pass --channel beta, --channel production or --channel beta,production (or --dry-run to only fetch)');
}

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

async function loadModules(): Promise<CompletionModule[]> {
  const files = globSync('src/resources/**/completions/*.ts', {
    cwd: repoRoot,
    posix: true,
    ignore: ['**/*.test.ts', '**/*.d.ts'],
  }).sort();

  const modules: CompletionModule[] = [];
  const keywords = versionKeywords();
  const schemas = new Map(createResources().map((r) => [r.getSettings().id, resourceJsonSchema(r)]));
  for (const file of files) {
    const filename = path.basename(file, '.ts');
    const dotIndex = filename.indexOf('.');
    if (dotIndex === -1) {
      throw new Error(
        `Completion file must be named <resource-type>.<jsonpath>.ts (e.g. homebrew.$.formulae.ts), got: ${file}`
      );
    }

    const resourceType = filename.slice(0, dotIndex);
    // [x] in file names stands for the [*] JSONPath wildcard ([*] is a glob pattern in import paths)
    const parameterPath = filename.slice(dotIndex + 1).replaceAll('[x]', '[*]');

    const mod = await import(url.pathToFileURL(path.join(repoRoot, file)).href);
    const moduleRunner: Runner = mod.runner ?? 'linux';
    if (!RUNNERS.includes(moduleRunner)) {
      throw new Error(`${file}: export const runner must be one of ${RUNNERS.join(', ')}, got "${mod.runner}"`);
    }

    if (typeof mod.default === 'function' || Array.isArray(mod.default?.ranked)) {
      const load = typeof mod.default === 'function' ? mod.default : async () => mod.default;
      const schema = schemaAtPath(schemas.get(resourceType) ?? {}, parameterPath) ?? undefined;
      const extra = keywords.get(`${resourceType} ${parameterPath}`) ?? [];
      keywords.delete(`${resourceType} ${parameterPath}`);
      const fetch = extra.length === 0 ? load : withKeywords(load, extra);
      modules.push({ file, resourceType, parameterPath, runner: moduleRunner, kind: 'fetch', fetch, schema });
    } else if (typeof mod.default?.mirrorParameter === 'string') {
      modules.push({
        file, resourceType, parameterPath, runner: moduleRunner, kind: 'mirror', mirrorParameter: mod.default.mirrorParameter,
      });
    } else {
      throw new Error(`${file}: default export must be an async function, byPopularity([...]) or { mirrorParameter: '$.<param>' }`);
    }
  }

  // Version parameters without a script still get their keywords
  for (const [key, extra] of keywords) {
    const [resourceType, parameterPath] = key.split(' ');
    modules.push({
      file: `(keywords of ${resourceType} ${parameterPath})`,
      resourceType,
      parameterPath,
      runner: 'linux',
      kind: 'fetch',
      fetch: async () => extra,
    });
  }

  return modules;
}

/**
 * The keywords of every version parameter that declares `versions` (`nvm $.nodeVersions` → current, latest, lts),
 * keyed by `<resource type> <parameter path>`.
 */
function versionKeywords(): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const resource of createResources()) {
    const settings = new ParsedResourceSettings(resource.getSettings());
    for (const [name, setting] of Object.entries(settings.parameterSettings as Record<string, ParsedParameterSetting>)) {
      if (setting.versions?.declared) {
        // current and latest always work; lts only when the parameter has an lts hook
        result.set(`${settings.id} $.${name}`, ['current', 'latest', ...(setting.versions.hasLts ? ['lts'] : [])]);
      }
    }
  }

  return result;
}

function withKeywords(fetch: () => Promise<string[] | RankedCompletions>, extra: string[]) {
  return async (): Promise<string[] | RankedCompletions> => {
    const result = await fetch();
    return Array.isArray(result) ? [...extra, ...result] : { ...result, ranked: [...extra, ...result.ranked] };
  };
}

// ---------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------

async function fetchModule(module: CompletionModule): Promise<FetchResult> {
  if (module.kind === 'mirror') {
    return { module, ok: true };
  }

  let timer: NodeJS.Timeout | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timed out after ${FETCH_TIMEOUT_MS / 1000}s`)), FETCH_TIMEOUT_MS);
    });
    const result = await Promise.race([module.fetch!(), timeout]);

    // byPopularity() lists are ordered most used first; the order is stored as popularity.
    const ranked = !Array.isArray(result) && Array.isArray(result?.ranked);
    const raw = Array.isArray(result) ? result : ranked ? result.ranked : null;
    if (!raw) {
      return { module, ok: false, error: `returned ${typeof result} instead of string[] or byPopularity(string[])` };
    }

    // Set keeps the first occurrence, so the popularity order survives de-duplication.
    let values = [...new Set(raw.filter((v): v is string => typeof v === 'string' && v.length > 0))];
    if (module.schema) {
      const invalid = new Set(invalidSuggestions(module.schema, values));
      if (invalid.size > 0) {
        console.log(`  - ${label(module)}: dropped ${invalid.size} the parameter doesn't accept (${[...invalid].slice(0, 5).join(', ')})`);
        values = values.filter((v) => !invalid.has(v));
      }
    }

    // An empty list almost always means the upstream source broke (changed markup, rate limit, ...).
    // Keep the existing completions instead of wiping them.
    if (values.length === 0) {
      return { module, ok: false, error: 'returned no values, keeping the existing completions' };
    }

    return { module, ok: true, values, ranked };
  } catch (error) {
    return { module, ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchAll(modules: CompletionModule[]): Promise<FetchResult[]> {
  const results: FetchResult[] = new Array(modules.length);
  let next = 0;

  async function worker() {
    while (next < modules.length) {
      const index = next++;
      const module = modules[index];
      const started = Date.now();
      results[index] = await fetchModule(module);
      const result = results[index];
      const took = ((Date.now() - started) / 1000).toFixed(1);
      if (!result.ok) {
        console.error(`  ✗ ${label(module)}: ${result.error} (${took}s)`);
      } else if (module.kind === 'mirror') {
        console.log(`  ✓ ${label(module)}: mirrors ${module.mirrorParameter}`);
      } else {
        console.log(`  ✓ ${label(module)}: ${result.values!.length} values${result.ranked ? ', ranked' : ''} (${took}s)`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(FETCH_CONCURRENCY, modules.length) }, worker));
  return results;
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/**
 * The Codify API's completion routes (codify-infrastructure workers/api, /v1/registry/completions), which write the
 * lists to D1, their source of truth. Authenticated with TEMPLATE_SYNC_API_KEY, like the template sync.
 */
interface RegistryApi {
  request<T>(method: string, route: string, channel: Channel, body?: unknown): Promise<T>;
}

function registryApi(apiUrl: string, apiKey: string): RegistryApi {
  return {
    async request<T>(method: string, route: string, channel: Channel, body?: unknown): Promise<T> {
      const separator = route.includes('?') ? '&' : '?';
      const response = await plainFetch(`${apiUrl}/v1/registry/${route}${separator}channel=${channel === 'beta' ? 'beta' : 'stable'}`, {
        method,
        headers: { Authorization: `Bearer ${apiKey}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!response.ok) {
        throw new Error(`${method} ${route}: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
      }

      return response.json() as Promise<T>;
    },
  };
}

type WriteOutcome = 'skipped' | 'unchanged' | 'written';

/** Replaces the stored list with the fetched one. The API writes only what changed, so writes are safe to repeat */
async function writeResult(api: RegistryApi, result: FetchResult & { ok: true }, channel: Channel): Promise<WriteOutcome> {
  const { module } = result;
  const list = module.kind === 'mirror'
    ? { resourceType: module.resourceType, parameterPath: module.parameterPath, mirrorParameterPath: module.mirrorParameter! }
    // 1 = most used. Unranked lists leave it null.
    : {
      resourceType: module.resourceType,
      parameterPath: module.parameterPath,
      values: result.values!.map((value, idx) => ({ value, popularity: result.ranked ? idx + 1 : null })),
    };

  for (let attempt = 0; ; attempt++) {
    try {
      const outcome = await api.request<{ status: WriteOutcome }>('PUT', 'completions', channel, list);
      return outcome.status;
    } catch (error) {
      if (attempt === WRITE_ATTEMPTS - 1) {
        throw error;
      }

      console.log(`  - ${label(module)}: ${error instanceof Error ? error.message : error}. Trying again`);
      await new Promise((resolve) => { setTimeout(resolve, WRITE_RETRY_DELAY_MS * (attempt + 1)); });
    }
  }
}

/**
 * Deletes the stored lists of this plugin's resources that no script writes. A script whose source is down still counts,
 * so its list stays. A list stays too while the channel's released resource still has the parameter. Returns what was
 * deleted.
 */
async function deleteLeftovers(api: RegistryApi, apiUrl: string, all: CompletionModule[], channel: Channel): Promise<string[]> {
  const stored = await api.request<{ resourceType: string; parameterPath: string }[]>('GET', 'completions/lists', channel);
  const ours = new Map(createResources().map((resource) => [resource.getSettings().id, resource]));
  const written = new Set(all.map((module) => `${module.resourceType} ${module.parameterPath}`));
  const leftovers = stored.filter((list) => ours.has(list.resourceType) && !written.has(`${list.resourceType} ${list.parameterPath}`));
  if (leftovers.length === 0) {
    return [];
  }

  // The released schemas of those resources (public)
  const types = [...new Set(leftovers.map((list) => list.resourceType))];
  const response = await plainFetch(`${apiUrl}/v1/registry/rpc/editor_resources`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_types: types, p_prerelease: channel === 'beta' }),
  });
  if (!response.ok) {
    throw new Error(`Reading the released schemas failed: HTTP ${response.status}`);
  }

  const { resources } = await response.json() as { resources: { type: string; schema: unknown }[] };
  const released = new Map(resources.map((r) => [r.type, (typeof r.schema === 'string' ? JSON.parse(r.schema) : r.schema ?? {}) as JsonSchemaNode]));

  const deleted: string[] = [];
  for (const { resourceType, parameterPath } of leftovers) {
    if (!isLeftoverCompletion(parameterPath, resourceJsonSchema(ours.get(resourceType)!), released.get(resourceType) ?? {})) {
      console.log(`  - ${resourceType} ${parameterPath}: no script, kept until the ${channel} release drops the parameter`);
      continue;
    }

    const query = `completions?resourceType=${encodeURIComponent(resourceType)}&parameterPath=${encodeURIComponent(parameterPath)}`;
    await api.request('DELETE', query, channel);
    console.log(`  - ${resourceType} ${parameterPath}: no script any more, deleted`);
    deleted.push(`${resourceType} ${parameterPath}`);
  }

  return deleted;
}

// ---------------------------------------------------------------------------
// Failure streaks
// ---------------------------------------------------------------------------

/** How many runs in a row each source has failed, read from and saved to the --failures file. */
function updateFailureStreaks(failed: CompletionModule[]): Map<string, number> {
  const file = args.failures;
  let previous: Record<string, number> = {};
  if (file && fs.existsSync(file)) {
    previous = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, number>;
  }

  const streaks = new Map(failed.map((module) => [label(module), (previous[label(module)] ?? 0) + 1]));
  // A run of some of the scripts says nothing about the others
  if (file && !args.only) {
    fs.writeFileSync(file, JSON.stringify(Object.fromEntries(streaks), null, 2));
  }

  return streaks;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function label(module: CompletionModule): string {
  return `${module.resourceType} ${module.parameterPath}`;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const summary: string[] = [];

const plainFetch = globalThis.fetch;
globalThis.fetch = retryingFetch(plainFetch);

const allModules = await loadModules();
const modules = allModules
  .filter((m) => m.runner === runner)
  .filter((m) => !args.only || m.file.includes(args.only));

console.log(
  `Runner: ${runner} · ${modules.length} of ${allModules.length} completion scripts · ` +
  (dryRun ? 'dry run (nothing is written)' : `writing to ${channels.join(', ')}`),
);

if (modules.length === 0) {
  console.log('Nothing to do.');
  process.exit(0);
}

console.log('\nFetching...');
const results = await fetchAll(modules);
const fetchFailures = results.filter((r) => !r.ok);

summary.push(`### Completions (${runner})`, '');
summary.push('| Resource | Parameter | Values | ' + (dryRun ? '' : channels.map((c) => `${c} |`).join(' ')));
summary.push('|---|---|---|' + (dryRun ? '' : channels.map(() => '---|').join('')));

const writeStatus = new Map<FetchResult, Partial<Record<Channel, string>>>();
let writeFailures = 0;
const leftovers: string[] = [];

if (!dryRun) {
  const apiKey = process.env.TEMPLATE_SYNC_API_KEY;
  const apiUrl = process.env.CODIFY_API_URL || 'https://api.codifycli.com';
  if (!apiKey) {
    fail('TEMPLATE_SYNC_API_KEY must be set to write completions (codify-infrastructure/scripts/deploy-secrets)');
  }

  const api = registryApi(apiUrl, apiKey);

  for (const channel of channels) {
    console.log(`\nWriting to ${channel}...`);
    for (const result of results) {
      const status = writeStatus.get(result) ?? {};
      writeStatus.set(result, status);

      if (!result.ok) {
        status[channel] = 'fetch failed';
        continue;
      }

      try {
        const outcome = await writeResult(api, result, channel);
        status[channel] = { skipped: 'not released', unchanged: 'unchanged', written: '✓' }[outcome];
        if (outcome === 'skipped') {
          console.log(`  - ${label(result.module)}: resource not in the ${channel} registry, skipped`);
        }
      } catch (error) {
        writeFailures++;
        status[channel] = '✗ write failed';
        console.error(`  ✗ ${label(result.module)}: ${error instanceof Error ? error.message : error}`);
      }
    }

    if (args.prune) {
      try {
        leftovers.push(...(await deleteLeftovers(api, apiUrl, allModules, channel)).map((name) => `${name} (${channel})`));
      } catch (error) {
        writeFailures++;
        console.error(`  ✗ ${error instanceof Error ? error.message : error}`);
      }
    }
  }
}

for (const result of results) {
  const values = !result.ok
    ? `✗ ${result.error}`
    : result.module.kind === 'mirror'
      ? `mirrors \`${result.module.mirrorParameter}\``
      : `${result.values!.length}${result.ranked ? ' (ranked)' : ''}`;
  const status = writeStatus.get(result) ?? {};
  summary.push(
    `| ${result.module.resourceType} | \`${result.module.parameterPath}\` | ${values} | ` +
    (dryRun ? '' : channels.map((c) => `${status[c] ?? ''} |`).join(' ')),
  );
}

if (leftovers.length > 0) {
  summary.push('', `Deleted lists without a script: ${leftovers.join(', ')}`);
}

if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
}

console.log(
  `\nDone: ${results.length - fetchFailures.length}/${results.length} fetched` +
  (dryRun ? '' : `, ${writeFailures} write failure(s)`),
);

const streaks = updateFailureStreaks(fetchFailures.map((r) => r.module));
let brokenSources = 0;
for (const result of results) {
  if (result.ok) continue;

  const runs = streaks.get(label(result.module))!;
  const broken = runs >= MAX_FAILED_RUNS;
  if (broken) brokenSources++;
  if (process.env.GITHUB_ACTIONS) {
    const since = runs > 1 ? ` (${runs} runs in a row)` : '';
    console.log(`::${broken ? 'error' : 'warning'}::${label(result.module)}: ${result.error.replaceAll('\n', ' ').slice(0, 300)}${since}`);
  }
}

// A source that is down for a day keeps its stored values and only warns. By hand (--dry-run, --only) every failure counts
const strict = dryRun || Boolean(args.only) || !args.failures;
process.exit(writeFailures > 0 || brokenSources > 0 || (strict && fetchFailures.length > 0) ? 1 : 0);
