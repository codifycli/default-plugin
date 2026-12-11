import { detectPackageManagers, PACKAGE_MANAGERS, ProjectFiles, quote } from '../project-install/package-managers.js';

/** The oldest Node.js version wrangler 4 runs on (its package.json engines field). */
export const MIN_NODE_VERSION = '22.12.0';

/** Frameworks create-cloudflare can scaffold (its --framework ids). */
export const C3_FRAMEWORKS = [
  'analog',
  'angular',
  'astro',
  'docusaurus',
  'gatsby',
  'hono',
  'next',
  'nuxt',
  'qwik',
  'react',
  'react-router',
  'redwood',
  'solid',
  'svelte',
  'tanstack-start',
  'vike',
  'vue',
  'waku',
] as const;

/** Plain Worker starters without a framework, mapped to their create-cloudflare --type ids. Scaffolded in TypeScript. */
export const C3_WORKER_TYPES = {
  worker: 'hello-world',
  'worker-api': 'openapi',
  'worker-cron': 'scheduled',
  'worker-durable-object': 'hello-world-durable-object',
  'worker-workflow': 'hello-world-workflows',
} as const;
export type WorkerTemplate = keyof typeof C3_WORKER_TYPES;

/** `static` is not a C3 framework: it maps to the assets-only starter (plain HTML/CSS/JS, no build step). */
export const SCAFFOLD_TEMPLATES = [
  'static',
  'worker',
  'worker-api',
  'worker-cron',
  'worker-durable-object',
  'worker-workflow',
  ...C3_FRAMEWORKS,
] as const;
export type ScaffoldTemplate = typeof SCAFFOLD_TEMPLATES[number];

function isWorkerTemplate(template: ScaffoldTemplate): template is WorkerTemplate {
  return template in C3_WORKER_TYPES;
}

export const WRANGLER_CONFIG_FILES = ['wrangler.json', 'wrangler.jsonc', 'wrangler.toml'] as const;

export interface WhoamiAccount {
  id: string;
  name: string;
}

export interface WhoamiResult {
  accounts: WhoamiAccount[];
  authType?: string;
  email?: string;
}

/**
 * Parses `wrangler whoami --json`. Returns null when not logged in or when the output can't be read. wrangler can print
 * other lines (update notices, warnings) around the JSON, so only the outermost {...} is parsed.
 */
export function parseWhoami(output: string): WhoamiResult | null {
  const start = output.indexOf('{');
  const end = output.lastIndexOf('}');
  if (start === -1 || end <= start) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(output.slice(start, end + 1));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || (parsed as { loggedIn?: unknown }).loggedIn !== true) {
    return null;
  }

  const { accounts, authType, email } = parsed as { accounts?: unknown; authType?: unknown; email?: unknown };
  return {
    accounts: Array.isArray(accounts)
      ? accounts
        .filter((a): a is { id: unknown; name?: unknown } => Boolean(a) && typeof a === 'object' && typeof a.id === 'string')
        .map((a) => ({ id: a.id as string, name: typeof a.name === 'string' ? a.name : '' }))
      : [],
    authType: typeof authType === 'string' ? authType : undefined,
    email: typeof email === 'string' ? email : undefined,
  };
}

export type WorkerLookup = 'exists' | 'missing' | 'multiple-accounts' | 'unknown';

/**
 * Interprets the result of `wrangler deployments list --name <name> --json`.
 *
 * - exists: the Worker has at least one deployment.
 * - missing: the Cloudflare API says the Worker does not exist (error 10007).
 * - multiple-accounts: the login can see several accounts and wrangler can't pick one without a prompt.
 * - unknown: anything else (not logged in, offline, wrangler not installed).
 */
export function interpretDeploymentsList(succeeded: boolean, output: string): WorkerLookup {
  if (succeeded) {
    return 'exists';
  }

  if (/more than one account available/i.test(output)) {
    return 'multiple-accounts';
  }

  if (/\b10007\b|does not exist|script_not_found/i.test(output)) {
    return 'missing';
  }

  return 'unknown';
}

/** Compares dotted versions ("v22.12.0", "22.11"). Returns <0, 0 or >0. Non-numeric parts count as 0. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => v.trim().replace(/^v/, '').split(/[.-]/).slice(0, 3).map((p) => Number.parseInt(p, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }

  return 0;
}

/** The create-cloudflare command that scaffolds `projectName` in the current directory. */
export function buildScaffoldCommand(projectName: string, template: ScaffoldTemplate): string {
  let templateFlags: string[];
  if (template === 'static') {
    templateFlags = ['--type=hello-world-assets-only'];
  } else if (isWorkerTemplate(template)) {
    templateFlags = [`--type=${C3_WORKER_TYPES[template]}`, '--lang=ts'];
  } else {
    templateFlags = [`--framework=${template}`, '--platform=workers'];
  }

  return [
    'npm create cloudflare@latest --',
    quote(projectName),
    ...templateFlags,
    // The cloudflare-worker resource deploys after the build, with the name from the config.
    '--no-deploy',
    '--no-open',
  ].join(' ');
}

export interface DeployCommandOptions {
  assets?: string;
  /** Set when the project has no wrangler config file: wrangler then needs a compatibility date or it prompts. */
  compatibilityDate?: string;
  name: string;
  wranglerBinary: string;
}

export function buildDeployCommand({ assets, compatibilityDate, name, wranglerBinary }: DeployCommandOptions): string {
  const parts = [wranglerBinary, 'deploy', '--name', quote(name)];
  if (assets) {
    parts.push('--assets', quote(assets));
  }

  if (compatibilityDate) {
    parts.push('--compatibility-date', compatibilityDate);
  }

  return parts.join(' ');
}

/**
 * The build to run before deploying when the config doesn't set one: the project's "build" script, run with the
 * package manager its lockfile (or packageManager field) points to. Undefined when there is nothing to build.
 */
export function defaultBuildCommand(files: ProjectFiles): string | undefined {
  const scripts = files.packageJson?.scripts;
  if (!scripts || typeof scripts !== 'object' || typeof (scripts as Record<string, unknown>).build !== 'string') {
    return undefined;
  }

  const manager = detectPackageManagers(files).find((m) => PACKAGE_MANAGERS[m].ecosystem === 'node') ?? 'npm';
  return `${manager} run build`;
}

export function hasWranglerConfig(files: ProjectFiles): boolean {
  return WRANGLER_CONFIG_FILES.some((f) => files.names.has(f));
}

/** Today's date as YYYY-MM-DD, the format wrangler expects for compatibility dates. */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Converts a Next.js app to run on Workers: adds wrangler.jsonc, open-next.config.ts and the deploy scripts. */
export const OPENNEXT_MIGRATE_COMMAND = 'npx --yes @opennextjs/cloudflare@latest migrate';
export const OPENNEXT_BUILD_COMMAND = 'npx opennextjs-cloudflare build';
export const OPENNEXT_DEPLOY_COMMAND = 'npx opennextjs-cloudflare deploy';

export const NEXT_CONFIG_FILES = ['next.config.js', 'next.config.mjs', 'next.config.cjs', 'next.config.ts', 'next.config.mts'];

export function hasNextConfig(files: ProjectFiles): boolean {
  return NEXT_CONFIG_FILES.some((f) => files.names.has(f));
}

/** Dependencies of @opennextjs/cloudflare and wrangler that run install scripts. */
export const OPENNEXT_BUILD_DEPENDENCIES = ['esbuild', 'workerd'] as const;

/**
 * pnpm 10 and newer only run the install scripts of approved packages, and pnpm 11 and newer fail the install when one
 * isn't approved. OpenNext's migrate runs a plain `pnpm add`, so for pnpm projects the adapter is installed first with
 * the scripts it needs approved. pnpm saves the approval (allowBuilds in pnpm-workspace.yaml), so the add that migrate
 * runs afterwards, and later installs of the project, pass too. Undefined when nothing has to be installed first.
 */
export function openNextPreinstallCommand(files: ProjectFiles, pnpmVersion?: string): string | undefined {
  const manager = detectPackageManagers(files).find((m) => PACKAGE_MANAGERS[m].ecosystem === 'node');
  const major = Number.parseInt(pnpmVersion?.trim() ?? '', 10);
  if (manager !== 'pnpm' || !(major >= 10)) {
    return undefined;
  }

  const allow = OPENNEXT_BUILD_DEPENDENCIES.map((name) => `--allow-build=${name}`).join(' ');
  return `pnpm add @opennextjs/cloudflare@latest ${allow}`;
}

/** Whether package.json depends on Next.js. */
export function isNextProject(files: ProjectFiles): boolean {
  const pkg = files.packageJson as { dependencies?: Record<string, unknown>; devDependencies?: Record<string, unknown> } | undefined;
  return Boolean(pkg?.dependencies?.next ?? pkg?.devDependencies?.next);
}

/** Next.js apps without a wrangler config need the OpenNext adapter: a static upload can't run their server code. */
export function needsOpenNext(files: ProjectFiles): boolean {
  return isNextProject(files) && !hasWranglerConfig(files);
}

const OPENNEXT_CONFIG_FILES = ['open-next.config.ts', 'open-next.config.js', 'open-next.config.mjs'];

/**
 * A Next.js app already set up for OpenNext (by an earlier apply or by hand). It has to be built with the OpenNext
 * build: a plain `next build` doesn't produce the .open-next/worker.js that its wrangler config deploys.
 */
export function isOpenNextProject(files: ProjectFiles): boolean {
  const pkg = files.packageJson as { dependencies?: Record<string, unknown>; devDependencies?: Record<string, unknown> } | undefined;
  const hasAdapter = Boolean(pkg?.dependencies?.['@opennextjs/cloudflare'] ?? pkg?.devDependencies?.['@opennextjs/cloudflare']);
  return isNextProject(files) && hasWranglerConfig(files)
    && (hasAdapter || OPENNEXT_CONFIG_FILES.some((f) => files.names.has(f)));
}

/**
 * Sets the Worker name (the first "name" key, the top-level one) in a wrangler.jsonc or wrangler.json file, and in
 * the service bindings that point at the Worker itself (OpenNext adds one named WORKER_SELF_REFERENCE).
 */
export function setWranglerName(config: string, name: string): string {
  const oldName = config.match(/"name"\s*:\s*"([^"]*)"/)?.[1];
  if (oldName === undefined) {
    return config;
  }

  const escaped = oldName.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
  return config
    .replace(/"name"\s*:\s*"[^"]*"/, `"name": ${JSON.stringify(name)}`)
    .replaceAll(new RegExp(`"service"\\s*:\\s*"${escaped}"`, 'g'), `"service": ${JSON.stringify(name)}`);
}

/**
 * Turns off Next.js Cache Components (`cacheComponents: true`, which create-next-app 16.5 turns on) and
 * `partialPrefetching`, which Next.js only allows with it. On Cloudflare Workers the OpenNext build of such an app
 * hangs on every request, so the site answers 500. Returns the config unchanged when neither is on.
 */
export function disableCacheComponents(config: string): string {
  return config.replaceAll(/\b(cacheComponents|partialPrefetching)(\s*:\s*)true\b/g, '$1$2false');
}

/**
 * Cloudflare refuses to deploy for an account whose email address isn't verified yet. New accounts get the
 * verification link by email when they sign up.
 */
export function isUnverifiedEmailError(output: string): boolean {
  return /verify (?:your )?e-?mail|e-?mail (?:address )?(?:is )?(?:not |un)verified|unverified e-?mail/i.test(output);
}
