import os from 'node:os';
import path from 'node:path';

export const DOWNLOAD_BASE_URL = 'https://dl.google.com/dl/cloudsdk/channels/rapid/downloads';

/** The Homebrew cask. It was called google-cloud-sdk until 2025. */
export const GCLOUD_CASKS = ['gcloud-cli', 'google-cloud-sdk'] as const;

/**
 * Components that come with every install. They are left out of `components` so a config doesn't have to list them
 * and `codify destroy` never offers to remove gcloud's own core.
 */
export const BUILT_IN_COMPONENTS = new Set([
  'bq',
  'bundled-python3-unix',
  'core',
  'gcloud',
  'gcloud-crc32c',
  'gcloud-deps',
  'gsutil',
]);

/** The archive Google publishes for this OS and CPU (https://cloud.google.com/sdk/docs/install) */
export function archiveName(platform: 'darwin' | 'linux', arm: boolean): string {
  return `google-cloud-cli-${platform}-${arm ? 'arm' : 'x86_64'}.tar.gz`;
}

export function archiveUrl(platform: 'darwin' | 'linux', arm: boolean): string {
  return `${DOWNLOAD_BASE_URL}/${archiveName(platform, arm)}`;
}

/** Where Codify installs the SDK on Linux: the folder Google's own install guide uses */
export function linuxSdkDir(home = os.homedir()): string {
  return path.join(home, 'google-cloud-sdk');
}

/** Where the Homebrew cask puts the SDK. Components (kubectl, ...) land in its bin folder. */
export function brewSdkDir(brewPrefix: string): string {
  return path.join(brewPrefix, 'share', 'google-cloud-sdk');
}

/** The line that puts the SDK's bin folder (gcloud and every component) on PATH. Appended so it never shadows another kubectl. */
export function pathLine(sdkDir: string): string {
  return `export PATH="$PATH:${sdkDir}/bin"`;
}

/** Component ids from `gcloud components list --only-local-state --format="value(id)"`, without the built-in ones */
export function parseComponentIds(output: string): string[] {
  return output
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[\da-z][\w.-]*$/.test(l))
    .filter((id) => !BUILT_IN_COMPONENTS.has(id));
}

/** gcloud installed with apt, dnf or snap refuses `gcloud components` and says so */
export function isComponentManagerDisabled(output: string): boolean {
  return /component manager\s+is disabled/i.test(output);
}

/** The value of `gcloud config get-value project`, or undefined when no project is set */
export function parseProject(output: string): string | undefined {
  const value = output
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l !== '' && !l.startsWith('(unset)') && !/^(your active configuration|warning|error)/i.test(l));

  return value && /^[\w.:-]+$/.test(value) ? value : undefined;
}

/** The first account of `gcloud auth list --filter=status:ACTIVE --format="value(account)"` */
export function parseActiveAccount(output: string): string | undefined {
  return output
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.includes('@'));
}

/** Where the application default credentials are kept (CLOUDSDK_CONFIG moves gcloud's config folder) */
export function adcPath(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  const configDir = env.CLOUDSDK_CONFIG && env.CLOUDSDK_CONFIG.trim() !== ''
    ? env.CLOUDSDK_CONFIG
    : path.join(home, '.config', 'gcloud');
  return path.join(configDir, 'application_default_credentials.json');
}

export type GcloudInstall = 'apt-or-dnf' | 'codify-linux' | 'homebrew' | 'other' | 'snap';

/** How the gcloud on PATH was installed, from its resolved path */
export function detectInstall(resolvedPath: string, home = os.homedir()): GcloudInstall {
  if (resolvedPath.startsWith(linuxSdkDir(home) + path.sep)) {
    return 'codify-linux';
  }

  if (/\/(?:Caskroom|homebrew|linuxbrew)\//i.test(resolvedPath) || resolvedPath.startsWith('/usr/local/share/google-cloud-sdk/')) {
    return 'homebrew';
  }

  if (resolvedPath.startsWith('/snap/')) {
    return 'snap';
  }

  if (resolvedPath.startsWith('/usr/lib/google-cloud-sdk/') || resolvedPath === '/usr/bin/gcloud') {
    return 'apt-or-dnf';
  }

  return 'other';
}
