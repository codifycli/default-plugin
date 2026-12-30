/**
 * Fetches auto-complete values for resource parameters and writes them to the
 * `resource_parameter_completions` Supabase table, which the Codify Editor reads.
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

import { createClient, SupabaseClient } from '@supabase/supabase-js';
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

// Rows per insert. A write that fails (Supabase stops statements after 8 seconds, and an insert that has to flush the
// search index can take longer) starts over with smaller batches
const BATCH_SIZES = [1000, 500, 200];
const WRITE_RETRY_DELAY_MS = 10_000;
const READ_PAGE_SIZE = 1000;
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

async function getResourceId(
  supabase: SupabaseClient,
  resourceType: string,
  prerelease: boolean,
  cache: Map<string, string | null>,
): Promise<string | null> {
  const key = `${resourceType}:${prerelease}`;
  if (cache.has(key)) {
    return cache.get(key)!;
  }

  const { data, error } = await supabase
    .from('registry_resources')
    .select('id')
    .eq('type', resourceType)
    .eq('prerelease', prerelease)
    .limit(1);

  if (error) {
    throw new Error(`Looking up resource '${resourceType}' failed: ${error.message}`);
  }

  const id = data?.[0]?.id ?? null;
  cache.set(key, id);
  return id;
}

interface CompletionRow {
  mirror_parameter_path: string | null;
  popularity: number | null;
  value: string | null;
}

type WriteOutcome = 'skipped' | 'unchanged' | 'written';

async function writeResult(
  supabase: SupabaseClient,
  result: FetchResult & { ok: true },
  channel: Channel,
  cache: Map<string, string | null>,
): Promise<WriteOutcome> {
  const { module } = result;

  for (let attempt = 0; ; attempt++) {
    try {
      const resourceId = await getResourceId(supabase, module.resourceType, channel === 'beta', cache);

      // Happens for resources on main that haven't been released to this channel yet.
      if (!resourceId) {
        return 'skipped';
      }

      const rows: CompletionRow[] = module.kind === 'mirror'
        ? [{ value: null, popularity: null, mirror_parameter_path: module.mirrorParameter! }]
        // 1 = most used. Unranked lists leave it null.
        : result.values!.map((value, idx) => ({
          value, popularity: result.ranked ? idx + 1 : null, mirror_parameter_path: null,
        }));

      // Most lists are the same as yesterday. Rewriting all of them every night is what made the writes time out
      if (attempt === 0 && await isStored(supabase, module, resourceId, rows)) {
        return 'unchanged';
      }

      await replaceRows(supabase, module, resourceId, rows, BATCH_SIZES[attempt]);
      return 'written';
    } catch (error) {
      if (attempt === BATCH_SIZES.length - 1) {
        throw error;
      }

      console.log(`  - ${label(module)}: ${error instanceof Error ? error.message : error}. Trying again`);
      await new Promise((resolve) => { setTimeout(resolve, WRITE_RETRY_DELAY_MS * (attempt + 1)); });
    }
  }
}

function rowKey(row: CompletionRow): string {
  return JSON.stringify([row.value, row.popularity, row.mirror_parameter_path]);
}

/** Whether the table already holds exactly these rows for the parameter. */
async function isStored(
  supabase: SupabaseClient,
  module: CompletionModule,
  resourceId: string,
  rows: CompletionRow[],
): Promise<boolean> {
  const { count, error: countError } = await supabase
    .from('resource_parameter_completions')
    .select('value', { count: 'exact', head: true })
    .eq('resource_type', module.resourceType)
    .eq('resource_id', resourceId)
    .eq('parameter_path', module.parameterPath);

  if (countError) {
    throw new Error(`Counting the stored completions failed: ${countError.message}`);
  }

  if (count !== rows.length) {
    return false;
  }

  const wanted = new Set(rows.map((row) => rowKey(row)));
  for (let from = 0; from < rows.length; from += READ_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('resource_parameter_completions')
      .select('value, popularity, mirror_parameter_path')
      .eq('resource_type', module.resourceType)
      .eq('resource_id', resourceId)
      .eq('parameter_path', module.parameterPath)
      .order('popularity')
      .order('value')
      .range(from, from + READ_PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Reading the stored completions failed: ${error.message}`);
    }

    // Deleting what was found also catches a value that is stored twice
    if (data.length === 0 || !data.every((row) => wanted.delete(rowKey(row as CompletionRow)))) {
      return false;
    }
  }

  return wanted.size === 0;
}

async function replaceRows(
  supabase: SupabaseClient,
  module: CompletionModule,
  resourceId: string,
  rows: CompletionRow[],
  batchSize: number,
): Promise<void> {
  const { error: deleteError } = await supabase
    .from('resource_parameter_completions')
    .delete()
    .eq('resource_type', module.resourceType)
    .eq('resource_id', resourceId)
    .eq('parameter_path', module.parameterPath);

  if (deleteError) {
    throw new Error(`Deleting old completions failed: ${deleteError.message}`);
  }

  for (let i = 0; i < rows.length; i += batchSize) {
    const { error } = await supabase
      .from('resource_parameter_completions')
      .insert(rows.slice(i, i + batchSize).map((row) => ({
        resource_type: module.resourceType,
        resource_id: resourceId,
        parameter_path: module.parameterPath,
        ...row,
      })));

    if (error) {
      throw new Error(`Inserting rows ${i}-${i + batchSize} failed: ${error.message}`);
    }
  }
}

/**
 * Deletes the stored lists of this plugin's resources that no script writes. A script whose source is down still counts,
 * so its list stays. Returns what was deleted.
 */
async function deleteLeftovers(supabase: SupabaseClient, all: CompletionModule[], channel: Channel): Promise<string[]> {
  const deleted: string[] = [];
  for (const resource of createResources()) {
    const type = resource.getSettings().id;
    const { data: registered, error } = await supabase
      .from('registry_resources')
      .select('id, schema')
      .eq('type', type)
      .eq('prerelease', channel === 'beta')
      .limit(1);

    if (error) {
      throw new Error(`Looking up resource '${type}' failed: ${error.message}`);
    }

    if (registered.length === 0) {
      continue;
    }

    const { id, schema } = registered[0];
    const released = (typeof schema === 'string' ? JSON.parse(schema) : schema ?? {}) as JsonSchemaNode;
    const keep = all.filter((module) => module.resourceType === type).map((module) => module.parameterPath);

    // One list per round: every row has the path, so asking for all of them at once would return thousands of rows
    for (;;) {
      let query = supabase
        .from('resource_parameter_completions')
        .select('parameter_path')
        .eq('resource_type', type)
        .eq('resource_id', id);
      if (keep.length > 0) {
        query = query.not('parameter_path', 'in', `(${keep.map((p) => `"${p}"`).join(',')})`);
      }

      const { data, error: findError } = await query.limit(1);
      if (findError) {
        throw new Error(`Looking for leftover completions of '${type}' failed: ${findError.message}`);
      }

      if (data.length === 0) {
        break;
      }

      const parameterPath = data[0].parameter_path as string;
      if (keep.includes(parameterPath)) {
        // The filter above didn't work. Going on would delete lists that are in use
        throw new Error(`Looking for leftover completions of '${type}' returned ${parameterPath}, which is in use`);
      }

      keep.push(parameterPath);
      if (!isLeftoverCompletion(parameterPath, resourceJsonSchema(resource), released)) {
        console.log(`  - ${type} ${parameterPath}: no script, kept until the ${channel} release drops the parameter`);
        continue;
      }

      const { error: deleteError } = await supabase
        .from('resource_parameter_completions')
        .delete()
        .eq('resource_type', type)
        .eq('resource_id', id)
        .eq('parameter_path', parameterPath);
      if (deleteError) {
        throw new Error(`Deleting ${type} ${parameterPath} failed: ${deleteError.message}`);
      }

      console.log(`  - ${type} ${parameterPath}: no script any more, deleted`);
      deleted.push(`${type} ${parameterPath}`);
    }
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
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    fail('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set to write completions');
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
    // Writes have their own retries, which start over from the delete: repeating one insert could store it twice
    global: { fetch: plainFetch },
  });
  const cache = new Map<string, string | null>();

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
        const outcome = await writeResult(supabase, result, channel, cache);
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
        leftovers.push(...(await deleteLeftovers(supabase, allModules, channel)).map((name) => `${name} (${channel})`));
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
