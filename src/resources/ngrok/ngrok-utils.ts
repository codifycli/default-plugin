import os from 'node:os';
import path from 'node:path';

/** ngrok's stable Linux builds, the tarballs its download page links to. Each holds a single `ngrok` binary. */
export function linuxDownloadUrl(arch: string = process.arch): string {
  const names: Record<string, string> = { arm: 'arm', arm64: 'arm64', ia32: '386', x64: 'amd64' };
  const name = names[arch];
  if (!name) {
    throw new Error(`ngrok has no Linux build for this CPU (${arch}).`);
  }

  return `https://bin.ngrok.com/c/bNyj1mQVY4c/ngrok-v3-stable-linux-${name}.tgz`;
}

/**
 * Where `ngrok config add-authtoken` writes, then the folder ngrok v2 used (v3 still reads it). macOS keeps it in
 * Application Support, Linux in $XDG_CONFIG_HOME (~/.config).
 */
export function configPaths(platform: string = process.platform, env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string[] {
  const legacy = path.join(home, '.ngrok2', 'ngrok.yml');
  if (platform === 'darwin') {
    return [path.join(home, 'Library', 'Application Support', 'ngrok', 'ngrok.yml'), legacy];
  }

  const xdg = env.XDG_CONFIG_HOME?.trim() || path.join(home, '.config');
  return [path.join(xdg, 'ngrok', 'ngrok.yml'), legacy];
}

const AUTHTOKEN_LINE = /^\s*authtoken:\s*["']?([^"'\s#]*)["']?\s*(?:#.*)?$/;

/** The authtoken in an ngrok.yml (`agent.authtoken` in v3, top level in v2), or null */
export function parseAuthtoken(yaml: string): null | string {
  for (const line of yaml.split(/\r?\n/)) {
    const token = line.match(AUTHTOKEN_LINE)?.[1];
    if (token) {
      return token;
    }
  }

  return null;
}

/** The ngrok.yml without its authtoken. An `agent:` section left empty goes too, so the file stays valid. */
export function removeAuthtoken(yaml: string): string {
  const lines = yaml.split('\n').filter((line) => !AUTHTOKEN_LINE.test(line));
  return lines.filter((line, i) => {
    if (!/^agent:\s*$/.test(line)) {
      return true;
    }

    const next = lines.slice(i + 1).find((l) => l.trim() !== '');
    return next !== undefined && /^\s+\S/.test(next);
  }).join('\n');
}

export type NgrokInstallKind = 'homebrew' | 'other' | 'release';

/** Where the ngrok binary came from, from its real path (symlinks resolved), so destroy only removes its own install */
export function installKind(realPath: string): NgrokInstallKind {
  if (realPath.includes('/Caskroom/ngrok/') || realPath.includes('/Cellar/ngrok/')) {
    return 'homebrew';
  }

  if (realPath === '/usr/local/bin/ngrok') {
    return 'release';
  }

  return 'other';
}
