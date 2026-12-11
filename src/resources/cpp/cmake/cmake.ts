import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { requiresOnMacOS } from '../../../utils/requires.js';
import { arePackagesInstalled, detectSystemPackageManager, installPackages, SystemPackageManager, uninstallPackages } from '../system-packages.js';

export const schema = z.object({
  ninja: z
    .boolean()
    .describe('Also install Ninja, a fast build tool that CMake can generate builds for (cmake -G Ninja). Defaults to false.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/cpp/cmake/README.md' })
  .describe('Installs CMake, the build system generator most C and C++ projects use (CMakeLists.txt), and optionally the Ninja build tool.');

export type CmakeConfig = z.infer<typeof schema>;

export function ninjaPackage(pm: SystemPackageManager): string {
  return pm === 'brew' || pm === 'pacman' ? 'ninja' : 'ninja-build';
}

const defaultConfig: Partial<CmakeConfig> = {
  ninja: true,
};

const exampleNinja: ExampleConfig = {
  title: 'CMake with Ninja',
  description: 'Install CMake and Ninja, so projects build with cmake -G Ninja, which is faster than make on most machines.',
  configs: [{
    type: 'cmake',
    ninja: true,
  }],
};

const exampleToolchain: ExampleConfig = {
  title: 'C++ toolchain with GCC, CMake and Conan',
  description: 'Install a compiler, CMake with Ninja and the Conan package manager to build C++ projects that use Conan for their libraries.',
  configs: [
    { type: 'gcc' },
    { type: 'cmake', ninja: true },
    { type: 'conan' },
  ],
};

export class CmakeResource extends Resource<CmakeConfig> {
  getSettings(): ResourceSettings<CmakeConfig> {
    return {
      id: 'cmake',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        ninja: { type: 'boolean', default: false, canModify: true, primary: true },
      },
      registry: {
        category: ResourceCategory.BUILD_TOOLS,
        keywords: ['c', 'c++', 'cpp', 'build-system', 'cmakelists', 'ninja', 'make'],
        homepage: 'https://cmake.org',
        defaultConfig,
        exampleConfigs: {
          example1: exampleNinja,
          example2: exampleToolchain,
        },
      },
    };
  }

  // Ask the package manager, not PATH: a cmake or ninja from somewhere else (pip, the official installer, a CI image)
  // can't be removed with it, so modify and destroy would never converge.
  override async refresh(): Promise<Partial<CmakeConfig> | null> {
    const pm = await detectSystemPackageManager();
    if (!(await arePackagesInstalled(pm, ['cmake']))) {
      return null;
    }

    return { ninja: await arePackagesInstalled(pm, [ninjaPackage(pm)]) };
  }

  override async create(plan: CreatePlan<CmakeConfig>): Promise<void> {
    const pm = await detectSystemPackageManager();
    await installPackages(pm, plan.desiredConfig.ninja ? ['cmake', ninjaPackage(pm)] : ['cmake']);
  }

  override async modify(pc: ParameterChange<CmakeConfig>, _plan: ModifyPlan<CmakeConfig>): Promise<void> {
    if (pc.name !== 'ninja') {
      return;
    }

    const pm = await detectSystemPackageManager();
    await (pc.newValue ? installPackages(pm, [ninjaPackage(pm)]) : uninstallPackages(pm, [ninjaPackage(pm)]));
  }

  override async destroy(plan: DestroyPlan<CmakeConfig>): Promise<void> {
    const pm = await detectSystemPackageManager();
    await uninstallPackages(pm, plan.currentConfig.ninja ? ['cmake', ninjaPackage(pm)] : ['cmake']);
  }
}
