import type { CompilerVersions } from '../major-versions.js';
import type { SystemPackageManager } from '../system-packages.js';

/** The packages that install the default GCC (C and C++ compilers, make and the C library headers). */
export function gccBasePackages(pm: SystemPackageManager): string[] {
  switch (pm) {
    case 'brew': {
      return ['gcc'];
    }

    case 'apt': {
      return ['build-essential'];
    }

    case 'dnf':
    case 'yum': {
      return ['gcc', 'gcc-c++', 'make'];
    }

    // Arch's gcc has the C and C++ compilers
    case 'pacman': {
      return ['gcc', 'make'];
    }
  }
}

export const GCC_VERSIONS: CompilerVersions = {
  displayName: 'GCC',
  resourceId: 'gcc',

  // On macOS gcc is Apple clang, so ask Homebrew which GCC it installed.
  defaultVersionCommand: (pm) => (pm === 'brew' ? 'brew list --formula --versions gcc' : 'gcc -dumpversion'),

  versionPackagePattern(pm) {
    switch (pm) {
      case 'brew': {
        return /^gcc@(\d+)$/;
      }

      case 'apt': {
        return /^g\+\+-(\d+)$/;
      }

      case 'dnf':
      case 'yum': {
        return /^gcc-toolset-(\d+)-gcc-c\+\+$/;
      }

      case 'pacman': {
        return /^gcc(\d+)$/;
      }
    }
  },

  versionPackages(pm, major) {
    switch (pm) {
      case 'brew': {
        return [`gcc@${major}`];
      }

      case 'apt': {
        return [`gcc-${major}`, `g++-${major}`];
      }

      // Fedora ships one GCC. RHEL, Rocky and Alma Linux add others as gcc-toolset-N in /opt/rh.
      case 'dnf':
      case 'yum': {
        return [`gcc-toolset-${major}-gcc`, `gcc-toolset-${major}-gcc-c++`];
      }

      // Arch keeps the previous releases as gcc14, gcc13... (gcc-14 and g++-14 on PATH)
      case 'pacman': {
        return [`gcc${major}`];
      }
    }
  },
};
