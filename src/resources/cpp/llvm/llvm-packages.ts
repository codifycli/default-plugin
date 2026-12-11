import type { CompilerVersions } from '../major-versions.js';
import type { SystemPackageManager } from '../system-packages.js';

/** clang, clang++, clang-format, clang-tidy, clangd, lld and lldb. */
export function llvmBasePackages(pm: SystemPackageManager): string[] {
  switch (pm) {
    case 'brew': {
      return ['llvm'];
    }

    case 'apt': {
      return ['clang', 'clang-format', 'clang-tidy', 'clangd', 'lld', 'lldb'];
    }

    // clang-tools-extra has clang-format, clang-tidy and clangd.
    case 'dnf':
    case 'yum': {
      return ['clang', 'clang-tools-extra', 'lld', 'lldb'];
    }

    // Arch's clang has clang-format, clang-tidy and clangd.
    case 'pacman': {
      return ['clang', 'lld', 'lldb'];
    }
  }
}

export const LLVM_VERSIONS: CompilerVersions = {
  displayName: 'LLVM',
  resourceId: 'llvm',

  // On macOS clang is Apple clang, so ask Homebrew which LLVM it installed.
  defaultVersionCommand: (pm) => (pm === 'brew' ? 'brew list --formula --versions llvm' : 'clang -dumpversion'),

  versionPackagePattern(pm) {
    switch (pm) {
      case 'brew': {
        return /^llvm@(\d+)$/;
      }

      case 'apt': {
        return /^clang-(\d+)$/;
      }

      case 'dnf':
      case 'pacman':
      case 'yum': {
        return /^clang(\d+)$/;
      }
    }
  },

  versionPackages(pm, major) {
    switch (pm) {
      case 'brew': {
        return [`llvm@${major}`];
      }

      case 'apt': {
        return ['clang', 'clang-format', 'clang-tidy', 'clangd', 'lld', 'lldb'].map((name) => `${name}-${major}`);
      }

      // Fedora's and Arch's packages for older releases (clang18, llvm18).
      case 'dnf':
      case 'pacman':
      case 'yum': {
        return [`clang${major}`, `llvm${major}`];
      }
    }
  },
};

/** The PATH line for Homebrew's LLVM. Prepended it replaces Apple clang, appended it only adds the tools Apple lacks. */
export function llvmPathLine(binDir: string, overrideAppleClang: boolean): string {
  return overrideAppleClang
    ? `export PATH="${binDir}:$PATH"`
    : `export PATH="$PATH:${binDir}"`;
}

/** Whether the shell startup file puts Homebrew's LLVM on PATH, and in front of Apple clang or after it. */
export function readLlvmPathLine(shellRc: string, binDir: string): { overrideAppleClang: boolean } | undefined {
  for (const line of shellRc.split('\n').map((l) => l.trim())) {
    if (line === llvmPathLine(binDir, true)) {
      return { overrideAppleClang: true };
    }

    if (line === llvmPathLine(binDir, false)) {
      return { overrideAppleClang: false };
    }
  }

  return undefined;
}
