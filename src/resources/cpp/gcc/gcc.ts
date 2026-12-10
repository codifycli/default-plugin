import {
  ExampleConfig,
  getPty,
  Resource,
  ResourceSettings,
  SpawnStatus,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { GCC_VERSIONS, gccBasePackages } from './gcc-packages.js';
import { requiresOnMacOS } from '../../../utils/requires.js';
import { CompilerVersionsParameter } from '../major-versions.js';
import { arePackagesInstalled, detectSystemPackageManager, installPackages, uninstallPackages } from '../system-packages.js';

export const schema = z.object({
  versions: z
    .array(z.string().regex(/^\d+$/, 'Use a major version such as "13"').describe('A GCC major version, e.g. "13".'))
    .describe('GCC major versions to install next to the default one (e.g. ["13", "14"]). Each adds gcc-<version> and g++-<version> commands.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/cpp/gcc/README.md' })
  .describe('Installs GCC, the GNU C and C++ compiler (gcc, g++ and make), and extra GCC versions such as gcc-13.');

export type GccConfig = z.infer<typeof schema>;

const defaultConfig: Partial<GccConfig> = {
  versions: [],
};

const exampleVersions: ExampleConfig = {
  title: 'GCC with an older version for legacy builds',
  description: 'Install the default GCC plus GCC 12, for projects that have not moved to a newer compiler yet.',
  configs: [{
    type: 'gcc',
    versions: ['12'],
  }],
};

const exampleCmake: ExampleConfig = {
  title: 'C++ build setup with GCC and CMake',
  description: 'Install GCC, CMake and Ninja, the usual toolchain for building C and C++ projects.',
  configs: [
    { type: 'gcc' },
    { type: 'cmake', ninja: true },
  ],
};

export class GccResource extends Resource<GccConfig> {
  getSettings(): ResourceSettings<GccConfig> {
    return {
      id: 'gcc',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        versions: { stateful: new CompilerVersionsParameter<GccConfig>(GCC_VERSIONS), order: 1, primary: true, destroyItems: true },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['c', 'c++', 'cpp', 'g++', 'compiler', 'gnu', 'build-essential', 'toolchain'],
        homepage: 'https://gcc.gnu.org',
        alternatives: ['llvm'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleVersions,
          example2: exampleCmake,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<GccConfig> | null> {
    const pm = await detectSystemPackageManager();
    if (pm === 'brew') {
      return await arePackagesInstalled(pm, gccBasePackages(pm)) ? {} : null;
    }

    // build-essential is only one way to get the compilers on Debian and Ubuntu: accept them however they got there.
    const $ = getPty();
    const { status } = await $.spawnSafe('command -v gcc && command -v g++ && command -v make');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  override async create(): Promise<void> {
    const pm = await detectSystemPackageManager();
    await installPackages(pm, gccBasePackages(pm));
  }

  override async destroy(): Promise<void> {
    const pm = await detectSystemPackageManager();
    await uninstallPackages(pm, gccBasePackages(pm));
  }
}
