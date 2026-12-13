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
 *     or `{ mirrorParameter: '$.other' }` (a mirror completion, served client side).
 *   - Version parameters that declare `versions` (plugin-core) get their keywords (current, latest, lts) added here,
 *     from the resource's settings, so the scripts only return releases. A version parameter without a script gets a
 *     completion with only its keywords.
 *   - An optional `export const runner = 'macos'` runs the script on the macOS job instead of
 *     the Linux one, for completions that need a macOS only CLI (xcrun, xcodes, ...).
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
import type { RankedCompletions } from '../src/utils/completions.js';

const RUNNERS = ['linux', 'macos'] as const;
type Runner = typeof RUNNERS[number];

const CHANNELS = ['beta', 'production'] as const;
type Channel = typeof CHANNELS[number];

const BATCH_SIZE = 1000;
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
    'dry-run': { type: 'boolean', default: false },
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

    if (typeof mod.default === 'function') {
      const extra = keywords.get(`${resourceType} ${parameterPath}`) ?? [];
      keywords.delete(`${resourceType} ${parameterPath}`);
      const fetch = extra.length === 0 ? mod.default : withKeywords(mod.default, extra);
      modules.push({ file, resourceType, parameterPath, runner: moduleRunner, kind: 'fetch', fetch });
    } else if (typeof mod.default?.mirrorParameter === 'string') {
      modules.push({
        file, resourceType, parameterPath, runner: moduleRunner, kind: 'mirror', mirrorParameter: mod.default.mirrorParameter,
      });
    } else {
      throw new Error(`${file}: default export must be an async function or { mirrorParameter: '$.<param>' }`);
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
    const values = [...new Set(raw.filter((v): v is string => typeof v === 'string' && v.length > 0))];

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

async function writeResult(
  supabase: SupabaseClient,
  result: FetchResult & { ok: true },
  channel: Channel,
  cache: Map<string, string | null>,
): Promise<'written' | 'skipped'> {
  const { module } = result;
  const resourceId = await getResourceId(supabase, module.resourceType, channel === 'beta', cache);

  // Happens for resources on main that haven't been released to this channel yet.
  if (!resourceId) {
    return 'skipped';
  }

  const { error: deleteError } = await supabase
    .from('resource_parameter_completions')
    .delete()
    .eq('resource_type', module.resourceType)
    .eq('resource_id', resourceId)
    .eq('parameter_path', module.parameterPath);

  if (deleteError) {
    throw new Error(`Deleting old completions failed: ${deleteError.message}`);
  }

  if (module.kind === 'mirror') {
    const { error } = await supabase
      .from('resource_parameter_completions')
      .insert({
        resource_type: module.resourceType,
        resource_id: resourceId,
        parameter_path: module.parameterPath,
        mirror_parameter_path: module.mirrorParameter,
      });

    if (error) {
      throw new Error(`Inserting mirror row failed: ${error.message}`);
    }

    return 'written';
  }

  const rows = result.values!.map((value, idx) => ({
    resource_type: module.resourceType,
    resource_id: resourceId,
    parameter_path: module.parameterPath,
    value,
    // 1 = most used. Unranked lists leave it null.
    popularity: result.ranked ? idx + 1 : null,
  }));

  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const { error } = await supabase
      .from('resource_parameter_completions')
      .insert(rows.slice(i, i + BATCH_SIZE));

    if (error) {
      throw new Error(`Inserting rows ${i}-${i + BATCH_SIZE} failed: ${error.message}`);
    }
  }

  return 'written';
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

if (!dryRun) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    fail('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set to write completions');
  }

  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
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
        status[channel] = outcome === 'written' ? '✓' : 'not released';
        if (outcome === 'skipped') {
          console.log(`  - ${label(result.module)}: resource not in the ${channel} registry, skipped`);
        }
      } catch (error) {
        writeFailures++;
        status[channel] = '✗ write failed';
        console.error(`  ✗ ${label(result.module)}: ${error instanceof Error ? error.message : error}`);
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

if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n');
}

console.log(
  `\nDone: ${results.length - fetchFailures.length}/${results.length} fetched` +
  (dryRun ? '' : `, ${writeFailures} write failure(s)`),
);

// Fail the job so a broken source is noticed, after writing everything that did work.
process.exit(fetchFailures.length > 0 || writeFailures > 0 ? 1 : 0);
