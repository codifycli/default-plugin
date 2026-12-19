import { getPty, SpawnStatus, Utils } from '@codifycli/plugin-core';

let curlReady = false;

/**
 * Installs curl with the system package manager when it's missing. Minimal Linux installs (Debian and Ubuntu server or
 * container images, fresh VMs) often come without it, and every resource that downloads with curl or runs a
 * `curl ... | sh` installer breaks with "curl: command not found". macOS always has /usr/bin/curl.
 *
 * runInstallScript() (download.ts) calls it, because install scripts download with curl themselves. Plain downloads go
 * through downloadFile(), which uses Node's fetch and needs no curl.
 */
export async function ensureCurl(): Promise<void> {
  if (curlReady || Utils.isMacOS()) {
    return;
  }

  // `command -v` is part of sh: `which` itself is missing from some minimal images
  const { status } = await getPty().spawnSafe('sh -c "command -v curl"');
  if (status !== SpawnStatus.SUCCESS) {
    Utils.log('Installing curl, which is needed to download the installer.');
    await Utils.installViaPkgMgr('curl');
  }

  curlReady = true;
}
