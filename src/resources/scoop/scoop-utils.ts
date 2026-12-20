import { psQuote } from '@codifycli/plugin-core';

/**
 * Pure helpers of the scoop resource: the PowerShell it runs and the parsing of `scoop export`. Nothing here runs a
 * process, so everything is unit tested on any OS.
 */

/** Scoop's install script (get.scoop.sh redirects to it) */
export const SCOOP_INSTALL_SCRIPT_URL = 'https://raw.githubusercontent.com/scoopinstaller/install/master/install.ps1';

/** Where Scoop lives: $env:SCOOP, else %USERPROFILE%\scoop (the default) */
export const SCOOP_ROOT = '$(if ($env:SCOOP) { $env:SCOOP } else { Join-Path $env:USERPROFILE \'scoop\' })';

/** scoop by its full path, so it is found right after the install, before the Path of this process has it */
export const SCOOP_PS1 = `(Join-Path ${SCOOP_ROOT} 'shims\\scoop.ps1')`;

/** A bucket name: main, extras, nerd-fonts, my_bucket */
export const BUCKET_NAME_REGEX = /^[\w.-]+$/;

/** An app: `git`, `extras/vscode` (from a bucket), `nodejs@20.11.0` (a version) */
export const APP_REGEX = /^(?:[\w.-]+\/)?[\w.+-]+(?:@[\w.+-]+)?$/;

export type ScoopBucket = string | { name: string; url: string };

export interface ExportedBucket {
  name: string;
  source?: string;
}

export interface ExportedApp {
  name: string;
  source?: string;
  version?: string;
}

export interface ScoopExport {
  apps: ExportedApp[];
  buckets: ExportedBucket[];
}

export function scoopCommand(args: string[]): string {
  return `& ${SCOOP_PS1} ${args.map((arg) => (/^[\w./@+-]+$/.test(arg) ? arg : psQuote(arg))).join(' ')}`;
}

export function bucketName(bucket: ScoopBucket): string {
  return typeof bucket === 'string' ? bucket : bucket.name;
}

export function isSameBucket(a: ScoopBucket, b: ScoopBucket): boolean {
  return bucketName(a).toLowerCase() === bucketName(b).toLowerCase();
}

/** The app's name without its bucket or version: `extras/vscode@1.2` is vscode */
export function appName(app: string): string {
  return app.replace(/^[^/]*\//, '').replace(/@.*$/, '');
}

/** Apps are the same when their names are (case insensitive): the bucket and version only say where to install from */
export function isSameApp(a: string, b: string): boolean {
  return appName(a).toLowerCase() === appName(b).toLowerCase();
}

export function bucketAddCommand(bucket: ScoopBucket): string {
  return typeof bucket === 'string'
    ? scoopCommand(['bucket', 'add', bucket])
    : scoopCommand(['bucket', 'add', bucket.name, bucket.url]);
}

export function bucketRemoveCommand(bucket: ScoopBucket): string {
  return scoopCommand(['bucket', 'rm', bucketName(bucket)]);
}

export function appInstallCommand(app: string): string {
  return scoopCommand(['install', app]);
}

export function appUninstallCommand(app: string): string {
  return scoopCommand(['uninstall', appName(app)]);
}

/**
 * Runs the install script. It refuses to run as an administrator unless told to (`-RunAsAdmin`): Scoop is meant to be
 * installed per user, but a terminal opened as an administrator is still the user's.
 */
export function installScoopCommand(scriptPath: string): string {
  return [
    '$codifyAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)',
    `if ($codifyAdmin) { & ${psQuote(scriptPath)} -RunAsAdmin } else { & ${psQuote(scriptPath)} }`,
  ].join('\n');
}

/**
 * `scoop uninstall scoop` runs Scoop's bin\uninstall.ps1, which removes every app, the buckets, the shims and the
 * Scoop folder, after asking `Are you sure? (yN)` with Read-Host. Codify's PowerShell is non interactive, so the
 * question is answered by a Read-Host function of this session (functions come before cmdlets). Persisted data
 * (`persist` folder) is kept, like Scoop does without `--purge`.
 */
export function uninstallScoopCommand(): string {
  return [
    'function Read-Host { \'y\' }',
    `& (Join-Path ${SCOOP_ROOT} 'apps\\scoop\\current\\bin\\uninstall.ps1') $false $false`,
  ].join('\n');
}

interface RawExport {
  apps?: Array<{ Name?: string; Source?: string; Version?: string }>;
  buckets?: Array<{ Name?: string; Source?: string }>;
}

/**
 * Parses `scoop export`: JSON with `buckets` (Name, Source) and `apps` (Name, Version, Source) since Scoop 0.2.4. Older
 * versions wrote one line per app (`git (v:2.43.0) [main]`) and no buckets.
 */
export function parseScoopExport(output: string): ScoopExport {
  const text = output.replace(/^\uFEFF/, '').trim();
  if (text.startsWith('{')) {
    const json = JSON.parse(text) as RawExport;
    return {
      apps: (json.apps ?? []).filter((app) => app.Name).map((app) => ({ name: app.Name!, source: app.Source || undefined, version: app.Version || undefined })),
      buckets: (json.buckets ?? []).filter((bucket) => bucket.Name).map((bucket) => ({ name: bucket.Name!, source: bucket.Source || undefined })),
    };
  }

  const apps: ExportedApp[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.trim().match(/^(\S+) \(v:([^)]+)\)(?: \*global\*)?(?: \[([^\]]+)])?/);
    if (match) {
      apps.push({ name: match[1], source: match[3], version: match[2] });
    }
  }

  return { apps, buckets: [] };
}

/** Installed buckets, written like the config when it declares them (a name alone, or with its url) */
export function bucketsLikeDesired(installed: ExportedBucket[], desired: ScoopBucket[] | null): ScoopBucket[] {
  return installed.map((bucket) => {
    const wanted = desired?.find((entry) => isSameBucket(entry, bucket.name));
    if (wanted === undefined) {
      return bucket.name;
    }

    if (typeof wanted === 'string') {
      return wanted;
    }

    // A different url is a different bucket: the plan then adds it again
    return { name: wanted.name, url: bucket.source ?? '' };
  });
}

/** Installed apps, written like the config when it declares them (`extras/vscode` for vscode) */
export function appsLikeDesired(installed: ExportedApp[], desired: string[] | null): string[] {
  return installed.map((app) => desired?.find((wanted) => isSameApp(wanted, app.name)) ?? app.name);
}

/** Bucket urls are compared without a trailing .git or slash, and without case */
export function isSameBucketUrl(a: string, b: string): boolean {
  const normalize = (url: string) => url.trim().replace(/\/+$/, '').replace(/\.git$/, '').toLowerCase();
  return normalize(a) === normalize(b);
}
