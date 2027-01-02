import os from 'node:os';
import path from 'node:path';

/** Fly.io's install script, from flyctl's install instructions */
export const INSTALL_SCRIPT_URL = 'https://fly.io/install.sh';

/** Where the install script puts flyctl and its fly link (~/.fly/bin, or $FLYCTL_INSTALL/bin) */
export function flyctlBinDir(home = os.homedir(), env: NodeJS.ProcessEnv = process.env): string {
  return path.join(env.FLYCTL_INSTALL || path.join(home, '.fly'), 'bin');
}

/** The folder the script installs into (~/.fly), which also holds the login (config.yml) and WireGuard peers */
export function flyctlHome(home = os.homedir(), env: NodeJS.ProcessEnv = process.env): string {
  return env.FLYCTL_INSTALL || path.join(home, '.fly');
}
