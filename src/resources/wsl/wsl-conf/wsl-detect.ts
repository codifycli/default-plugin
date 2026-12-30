import fs from 'node:fs/promises';

export interface WslSignals {
  /** WSL_DISTRO_NAME, set by WSL in every process of a distro (not in services started by systemd) */
  distroName?: string;
  /** Whether /proc/sys/fs/binfmt_misc/WSLInterop (or WSLInterop-late, WSL 2.x with systemd) exists */
  hasInterop: boolean;
  /** /proc/sys/kernel/osrelease: WSL kernels end with -microsoft-standard-WSL2 (WSL 1: -Microsoft) */
  kernelRelease?: string;
}

/** Whether these signals come from a Linux running under WSL. Pure, for the tests */
export function isWslFrom(signals: WslSignals): boolean {
  return Boolean(signals.distroName)
    || signals.hasInterop
    || /microsoft|wsl/i.test(signals.kernelRelease ?? '');
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

/** Whether this process runs in a WSL distribution */
export async function isWsl(): Promise<boolean> {
  if (process.platform !== 'linux') {
    return false;
  }

  let kernelRelease: string | undefined;
  try {
    kernelRelease = await fs.readFile('/proc/sys/kernel/osrelease', 'utf8');
  } catch {
    kernelRelease = undefined;
  }

  return isWslFrom({
    distroName: process.env.WSL_DISTRO_NAME,
    hasInterop: await exists('/proc/sys/fs/binfmt_misc/WSLInterop') || await exists('/proc/sys/fs/binfmt_misc/WSLInterop-late'),
    kernelRelease,
  });
}

/** WSL only reads /etc/wsl.conf when the distro starts */
export function wslConfApplyNote(distro?: string): string {
  const terminate = distro ? `wsl --terminate ${distro}` : 'wsl --terminate <distro>';
  return `WSL reads /etc/wsl.conf when the distro starts. Close it and run \`${terminate}\` in Windows (PowerShell) for the changes to apply.`;
}
