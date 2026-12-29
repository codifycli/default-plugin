import { getPty, PackageManager, SpawnStatus, Utils } from '@codifycli/plugin-core';

/** Where Arch's openssl-3 package puts OpenSSL 3's headers and libraries (OpenSSL 4 is Arch's openssl). */
export const ARCH_OPENSSL_3_INCLUDE = '/usr/include/openssl-3';
export const ARCH_OPENSSL_3_LIB = '/usr/lib/openssl-3';

/**
 * CPython releases before 3.13 don't build their ssl module against OpenSSL 4 ("The Python ssl extension was not
 * compiled"). pypy, miniconda and other distributions pyenv installs bring their own.
 */
export function needsOpenSsl3(version: string): boolean {
  const match = version.trim().match(/^(\d+)\.(\d+)/);
  if (!match) {
    return false;
  }

  const [major, minor] = [Number(match[1]), Number(match[2])];
  return major < 3 || (major === 3 && minor <= 12);
}

/** The variables python-build passes to ./configure so it compiles against OpenSSL 3, and finds it at run time. */
export function openSsl3BuildEnv(): Record<string, string> {
  return {
    CPPFLAGS: `-I${ARCH_OPENSSL_3_INCLUDE}`,
    LDFLAGS: `-L${ARCH_OPENSSL_3_LIB} -Wl,-rpath,${ARCH_OPENSSL_3_LIB}`,
    PKG_CONFIG_PATH: `${ARCH_OPENSSL_3_LIB}/pkgconfig`,
  };
}

/**
 * On Arch (openssl is OpenSSL 4) the build environment for CPython releases before 3.13: OpenSSL 3 from the
 * openssl-3 package, installed when it's missing. Other systems build against their own OpenSSL.
 */
export async function pythonBuildEnv(version: string): Promise<Record<string, string> | undefined> {
  if (!Utils.isArchBased() || !needsOpenSsl3(version)) {
    return undefined;
  }

  const $ = getPty();
  if ((await $.spawnSafe('pacman -Q openssl-3')).status !== SpawnStatus.SUCCESS) {
    Utils.log(`Installing openssl-3 with pacman: Python ${version} doesn't build against OpenSSL 4, Arch's openssl.`);
    await Utils.installViaPkgMgr('openssl-3', undefined, PackageManager.PACMAN);
  }

  return openSsl3BuildEnv();
}
