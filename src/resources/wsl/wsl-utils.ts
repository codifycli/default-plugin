import { OsRelease, parseOsRelease, psQuote } from '@codifycli/plugin-core';

/**
 * Pure helpers of the wsl resource: decoding wsl.exe's output, parsing its lists, building the commands. Nothing here
 * runs a process, so everything is unit tested on any OS.
 */

/** A distro name as WSL accepts it (`wsl --list --online` names: Ubuntu, Ubuntu-24.04, kali-linux, openSUSE-Tumbleweed) */
export const DISTRO_NAME_REGEX = /^[\w.-]+$/;

/** A Linux user name that useradd accepts on every distro (lowercase, starts with a letter or _, at most 32 characters) */
export const LINUX_USERNAME_REGEX = /^[_a-z][\w-]{0,31}$/;

/**
 * wsl.exe writes its own messages (lists, status, errors) as UTF-16LE when its output is a pipe, unless `WSL_UTF8=1`
 * is set (WSL 0.64+). What Linux programs print is passed through as is (UTF-8). Decodes either.
 */
export function decodeWslOutput(output: Buffer | string): string {
  if (typeof output === 'string') {
    return output.replaceAll('\0', '').replace(/^\uFEFF/, '');
  }

  const hasUtf16Bom = output.length >= 2 && output[0] === 0xFF && output[1] === 0xFE;
  if (hasUtf16Bom || looksLikeUtf16Le(output)) {
    return output.toString('utf16le').replace(/^\uFEFF/, '').replaceAll('\0', '');
  }

  return output.toString('utf8').replace(/^\uFEFF/, '').replaceAll('\0', '');
}

/** ASCII text in UTF-16LE has a zero every other byte */
function looksLikeUtf16Le(output: Buffer): boolean {
  const sample = output.subarray(0, Math.min(output.length, 200));
  if (sample.length < 2) {
    return false;
  }

  let zeros = 0;
  for (let i = 1; i < sample.length; i += 2) {
    if (sample[i] === 0) zeros++;
  }

  return zeros >= Math.floor(sample.length / 2) * 0.6;
}

export interface WslDistro {
  name: string;
  /** Running, Stopped, Installing, Converting... */
  state?: string;
  /** 1 or 2 */
  version?: number;
  isDefault: boolean;
}

/**
 * Parses `wsl --list --verbose`:
 *
 * ```
 *   NAME              STATE           VERSION
 * * Ubuntu            Running         2
 *   docker-desktop    Stopped         2
 * ```
 *
 * The header is localized, so lines are recognized by their shape (the last column is the version), not the header.
 */
export function parseWslListVerbose(output: string): WslDistro[] {
  const distros: WslDistro[] = [];
  for (const rawLine of output.split(/\r?\n/)) {
    const tokens = rawLine.trim().split(/\s+/).filter(Boolean);
    const isDefault = tokens[0] === '*';
    if (isDefault) tokens.shift();

    // NAME, the state (several words in some languages: "Wird ausgeführt"), the version
    const version = tokens.at(-1);
    if (tokens.length < 3 || (version !== '1' && version !== '2') || !DISTRO_NAME_REGEX.test(tokens[0])) {
      continue;
    }

    distros.push({ isDefault, name: tokens[0], state: tokens.slice(1, -1).join(' '), version: Number(version) });
  }

  return distros;
}

/** Parses `wsl --list --quiet`: one distro name per line */
export function parseWslListQuiet(output: string): string[] {
  return output.split(/\r?\n/).map((line) => line.trim()).filter((line) => DISTRO_NAME_REGEX.test(line));
}

/** WSL compares distro names without case */
export function findDistro<T extends { name: string } | string>(distros: T[], name: string): T | undefined {
  return distros.find((distro) => (typeof distro === 'string' ? distro : distro.name).toLowerCase() === name.toLowerCase());
}

/**
 * Whether `wsl --install --no-distribution` (or the distro install) left a restart to do. Windows says so in the
 * output ("Changes will not be effective until the system is rebooted.") and with exit code 3010
 * (ERROR_SUCCESS_REBOOT_REQUIRED) or 1641 (ERROR_SUCCESS_REBOOT_INITIATED).
 */
export function needsRestart(exitCode: number, output: string): boolean {
  if (exitCode === 3010 || exitCode === 1641) {
    return true;
  }

  return /\b(reboot|restart)(ed)?\b/i.test(output)
    && /(not be effective|required|requires|until the system|to take effect|to complete)/i.test(output);
}

export type LinuxFamily = 'arch' | 'debian' | 'other' | 'rpm';

const RPM_IDS = new Set(['almalinux', 'amzn', 'azurelinux', 'centos', 'fedora', 'mariner', 'ol', 'opensuse', 'rhel', 'rocky', 'sles', 'suse']);

/** The family of a distro from its os-release (`ID` and `ID_LIKE`), for the group of sudo users */
export function linuxFamily(osRelease: OsRelease | string): LinuxFamily {
  const release = typeof osRelease === 'string' ? parseOsRelease(osRelease) : osRelease;
  const ids = [release.id, ...release.idLike].filter(Boolean) as string[];

  if (ids.some((id) => id === 'debian' || id === 'ubuntu')) return 'debian';
  if (ids.some((id) => id === 'arch')) return 'arch';
  if (ids.some((id) => RPM_IDS.has(id) || id.startsWith('opensuse'))) return 'rpm';
  return 'other';
}

/** Debian and Ubuntu give sudo to the `sudo` group, Fedora, RHEL, SUSE and Arch to `wheel` */
export function sudoGroup(family: LinuxFamily): string {
  return family === 'debian' ? 'sudo' : 'wheel';
}

/** `wsl.exe` with arguments, quoted for Windows PowerShell 5.1 (the shell of the plugin's commands on Windows) */
export function wslCommand(args: string[]): string {
  return ['wsl.exe', ...args.map((arg) => (/^[\w./:=-]+$/.test(arg) ? arg : psQuote(arg)))].join(' ');
}

/**
 * Runs a program in the distro as root. `-e` runs it without a shell and avoids `--`, which PowerShell can swallow
 * before it reaches a native program.
 */
/**
 * `wsl -e` looks programs up in the PATH WSL gives it, which can leave out the sbin folders (useradd and chpasswd are
 * in /usr/sbin): run them through env with the system's folders first.
 */
export const DISTRO_PATH = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';

export function inDistroArgs(program: string[]): string[] {
  return ['/usr/bin/env', `PATH=${DISTRO_PATH}`, ...program];
}

export function wslRootArgs(distro: string, program: string[]): string[] {
  return ['-d', distro, '-u', 'root', '-e', ...inDistroArgs(program)];
}

/** `useradd` for the distro's user: a home folder, bash as its shell and the group that may use sudo */
export function useraddArgs(username: string, group: string): string[] {
  return ['useradd', '-m', '-s', '/bin/bash', '-G', group, username];
}

/**
 * Sets `default=<user>` in the `[user]` section of /etc/wsl.conf, keeping everything else. The fallback for WSL
 * versions without `wsl --manage <distro> --set-default-user`: every WSL 2 reads it when the distro starts.
 */
export function setWslConfDefaultUser(contents: string, username: string): string {
  const lines = contents.replaceAll('\r\n', '\n').split('\n');
  if (lines.at(-1) === '') {
    lines.pop();
  }

  const sectionStart = lines.findIndex((line) => /^\s*\[user]\s*$/i.test(line));
  if (sectionStart === -1) {
    const prefix = lines.length > 0 ? [...lines, ''] : [];
    return [...prefix, '[user]', `default=${username}`, ''].join('\n');
  }

  let sectionEnd = lines.findIndex((line, idx) => idx > sectionStart && /^\s*\[.*]\s*$/.test(line));
  if (sectionEnd === -1) {
    sectionEnd = lines.length;
  }

  const defaultLine = lines.findIndex((line, idx) => idx > sectionStart && idx < sectionEnd && /^\s*default\s*=/i.test(line));
  if (defaultLine === -1) {
    lines.splice(sectionStart + 1, 0, `default=${username}`);
  } else {
    lines[defaultLine] = `default=${username}`;
  }

  return [...lines, ''].join('\n');
}

/** The Arch image has no sudo rule for wheel: this drop-in adds one (sudoers.d files must be 0440 and not end in ~ or .) */
export const ARCH_SUDOERS_FILE = '/etc/sudoers.d/10-codify-wheel';
export const ARCH_SUDOERS_RULE = '%wheel ALL=(ALL:ALL) ALL\n';

interface DistributionInfo {
  Default?: string;
  Distributions?: Array<{ Name?: string }>;
  ModernDistributions?: Record<string, Array<{ Default?: boolean; Name?: string }>>;
}

/**
 * The distro names `wsl --install -d` accepts, from Microsoft's DistributionInfo.json (what `wsl --list --online`
 * reads): the default of each family first (Ubuntu, Debian, archlinux...), then the other versions, then the legacy
 * Store distros. No duplicates.
 */
export function distributionNames(info: DistributionInfo): string[] {
  const names: string[] = [];
  const add = (name: string | undefined) => {
    if (name && DISTRO_NAME_REGEX.test(name) && !names.includes(name)) names.push(name);
  };

  add(info.Default);
  const families = Object.values(info.ModernDistributions ?? {});
  for (const family of families) add(family.find((distro) => distro.Default)?.Name);
  for (const family of families) for (const distro of family) add(distro.Name);
  for (const distro of info.Distributions ?? []) add(distro.Name);

  return names;
}

/**
 * PowerShell that makes `uid` the distro's default user in its WSL registry key (HKCU\...\Lxss\{guid}: DefaultUid,
 * what `wsl --manage --set-default-user` writes) and marks its first-launch setup as done (RunOOBE 0: images with an
 * oobe command in /etc/wsl-distribution.conf, like Ubuntu's, otherwise ask for a new user on the first shell even
 * though Codify created one). Prints "missing" when no key has that distro name.
 */
export function registryDefaultUserScript(distro: string, uid: number): string {
  const name = distro.replaceAll("'", "''");
  return [
    "$key = Get-ChildItem 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Lxss' -ErrorAction SilentlyContinue |",
    `  Where-Object { (Get-ItemProperty $_.PSPath).DistributionName -eq '${name}' } | Select-Object -First 1`,
    "if (-not $key) { Write-Output 'missing'; exit 0 }",
    `Set-ItemProperty -LiteralPath $key.PSPath -Name DefaultUid -Value ${uid} -Type DWord`,
    'Set-ItemProperty -LiteralPath $key.PSPath -Name RunOOBE -Value 0 -Type DWord',
    "Write-Output 'ok'",
  ].join('\n');
}
