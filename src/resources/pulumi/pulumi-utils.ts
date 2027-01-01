import os from 'node:os';
import path from 'node:path';

import { shellArg } from '../../utils/shell-escape.js';

export const INSTALL_SCRIPT_URL = 'https://get.pulumi.com';
export const PULUMI_CLOUD_URL = 'https://api.pulumi.com';
export const LOCAL_BACKEND_URL = 'file://~';

/** local, cloud, or a backend URL: Pulumi Cloud or a self-hosted service (https), a bucket (s3, azblob, gs) or a folder (file) */
export const BACKEND_REGEX = /^(?:local|cloud|(?:https?|s3|azblob|gs|file):\/\/[^\s'"`$\\]+)$/;

/** Where the install script puts Pulumi on Linux (~/.pulumi/bin) */
export function pulumiBinDir(home = os.homedir()): string {
  return path.join(home, '.pulumi', 'bin');
}

/** ~/.pulumi/credentials.json, where pulumi login saves the backend it's logged in to */
export function credentialsPath(home = os.homedir()): string {
  return path.join(process.env.PULUMI_HOME || path.join(home, '.pulumi'), 'credentials.json');
}

/** The URL pulumi login stores for a backend: local is file://~ and cloud is Pulumi Cloud's API */
export function backendUrl(backend: string): string {
  if (backend === 'local') return LOCAL_BACKEND_URL;
  if (backend === 'cloud') return PULUMI_CLOUD_URL;
  return backend.replace(/\/+$/, '');
}

export function isSameBackend(desired: string, current: string): boolean {
  return backendUrl(desired) === backendUrl(current);
}

/** The backend in credentials.json ("current"), written the way the config names it when it's the same one */
export function parseCurrentBackend(credentials: string): null | string {
  try {
    const current = JSON.parse(credentials)?.current;
    if (typeof current !== 'string' || !current) return null;
    if (current === LOCAL_BACKEND_URL) return 'local';
    if (backendUrl(current) === PULUMI_CLOUD_URL) return 'cloud';
    return current;
  } catch {
    return null;
  }
}

export function loginCommand(backend: string): string {
  if (backend === 'local') return 'pulumi login --local';
  if (backend === 'cloud') return 'pulumi login';
  return `pulumi login ${shellArg(backend)}`;
}

/** Pulumi Cloud asks for an access token (or to press Enter and log in in the browser) unless PULUMI_ACCESS_TOKEN is set */
export function needsUserInput(backend: string): boolean {
  const url = backendUrl(backend);
  return url.startsWith('https://') || url.startsWith('http://');
}
