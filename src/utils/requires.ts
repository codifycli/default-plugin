import { Utils } from '@codifycli/plugin-core';

export type MacOSPrerequisite = 'homebrew' | 'xcode-tools';

/**
 * Value for `requires` in getSettings(): the resources this resource needs on macOS. The CLI adds them when the config
 * doesn't declare them (homebrew itself requires xcode-tools, so `requiresOnMacOS('homebrew')` brings in both).
 *
 * - `homebrew`: installs or uninstalls with brew on macOS (`Utils.installViaPkgMgr`, `brew ...`).
 * - `xcode-tools` (Xcode Command Line Tools): runs git, make, clang or python3 from /usr/bin. On a fresh Mac those are
 *   stubs that open an "install developer tools" dialog, and `which git` still succeeds.
 */
export function requiresOnMacOS(...types: MacOSPrerequisite[]): string[] {
  return Utils.isMacOS() ? types : [];
}

export type LinuxPrerequisite = 'curl';

/**
 * Value for `requires` in getSettings(): the resources this resource needs on Linux, which the CLI adds to the plan
 * when the config doesn't declare them.
 *
 * - `curl`: runs an install script (`runInstallScript` from src/utils/download.ts). The scripts download with curl, and
 *   minimal Linux installs don't have it. macOS always has /usr/bin/curl.
 */
export function requiresOnLinux(...types: LinuxPrerequisite[]): string[] {
  return Utils.isLinux() ? types : [];
}
