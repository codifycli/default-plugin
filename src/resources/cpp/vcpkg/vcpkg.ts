import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  getPty,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import path from 'node:path';

import { DEFAULT_VCPKG_DIRECTORY, VcpkgPackagesParameter, vcpkgRoot } from './packages-parameter.js';
import { vcpkgShellRcLines } from './vcpkg-utils.js';
import { requiresOnMacOS } from '../../../utils/requires.js';
import { assertSafeDoubleQuotedShellValue, shellArg } from '../../../utils/shell-escape.js';

export const schema = z.object({
  directory: z
    .string()
    .describe('Where vcpkg is cloned. It becomes VCPKG_ROOT. Defaults to ~/vcpkg.')
    .optional(),
  packages: z
    .array(z.string())
    .describe('C and C++ libraries to install for every project on this machine (classic mode), e.g. ["fmt", "spdlog", "boost-asio"]. Add features in brackets ("curl[ssl]") or a triplet after a colon ("zlib:x64-linux-dynamic").')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/cpp/vcpkg/README.md' })
  .describe('Installs vcpkg, Microsoft\'s C and C++ package manager, sets VCPKG_ROOT and installs libraries such as fmt, boost or openssl.');

export type VcpkgConfig = z.infer<typeof schema>;

const defaultConfig: Partial<VcpkgConfig> = {
  packages: [],
};

const examplePackages: ExampleConfig = {
  title: 'vcpkg with common C++ libraries',
  description: 'Install vcpkg in ~/vcpkg with fmt, spdlog and nlohmann-json ready for any CMake project on the machine.',
  configs: [{
    type: 'vcpkg',
    packages: ['fmt', 'spdlog', 'nlohmann-json'],
  }],
};

const exampleProject: ExampleConfig = {
  title: 'Build tools and a vcpkg project',
  description: 'Install CMake, Ninja and vcpkg, clone a project and install the libraries its vcpkg.json lists.',
  configs: [
    { type: 'cmake', ninja: true },
    { type: 'vcpkg' },
    { type: 'git-repository', repository: 'git@github.com:org/my-cpp-app.git', directory: '~/projects/my-cpp-app' },
    { type: 'project-install', directory: '~/projects/my-cpp-app', packageManagers: ['vcpkg'] },
  ],
};

/** What vcpkg needs to bootstrap and to download ports on Linux (https://learn.microsoft.com/vcpkg/get_started). */
const LINUX_PREREQUISITES = ['git', 'curl', 'zip', 'unzip', 'tar'];

export class VcpkgResource extends Resource<VcpkgConfig> {
  getSettings(): ResourceSettings<VcpkgConfig> {
    return {
      id: 'vcpkg',
      requires: requiresOnMacOS('xcode-tools'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // Ports are built from source with CMake and the compiler.
      dependencies: ['gcc', 'llvm', 'cmake'],
      parameterSettings: {
        directory: { type: 'directory', default: DEFAULT_VCPKG_DIRECTORY },
        packages: { stateful: new VcpkgPackagesParameter(), order: 1, primary: true, destroyItems: true },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['c', 'c++', 'cpp', 'libraries', 'microsoft', 'manifest'],
        homepage: 'https://vcpkg.io',
        alternatives: ['conan'],
        defaultConfig,
        exampleConfigs: {
          example1: examplePackages,
          example2: exampleProject,
        },
      },
    };
  }

  override async refresh(parameters: Partial<VcpkgConfig>): Promise<Partial<VcpkgConfig> | null> {
    const root = vcpkgRoot(parameters);
    if (!(await FileUtils.fileExists(path.join(root, 'vcpkg')))) {
      return null;
    }

    return { directory: parameters.directory ?? DEFAULT_VCPKG_DIRECTORY };
  }

  override async create(plan: CreatePlan<VcpkgConfig>): Promise<void> {
    const $ = getPty();
    const root = vcpkgRoot(plan.desiredConfig);
    assertSafeDoubleQuotedShellValue(root, 'vcpkg directory');

    if (Utils.isLinux()) {
      const missing: string[] = [];
      for (const tool of LINUX_PREREQUISITES) {
        const { status } = await $.spawnSafe(`command -v ${tool}`);
        if (status !== SpawnStatus.SUCCESS) {
          missing.push(tool);
        }
      }

      if (missing.length > 0) {
        Utils.log(`Installing ${missing.join(', ')}, which vcpkg needs to download and unpack libraries.`);
        await Utils.installViaPkgMgr(missing.join(' '));
      }
    }

    if (!(await FileUtils.dirExists(path.join(root, '.git')))) {
      await $.spawn(`git clone https://github.com/microsoft/vcpkg.git ${shellArg(root)}`, { interactive: true });
    }

    await $.spawn(`${shellArg(path.join(root, 'bootstrap-vcpkg.sh'))} -disableMetrics`, { cwd: root, interactive: true });
    await removeShellRcLines(root);
    await FileUtils.addAllToShellRc(vcpkgShellRcLines(root));
  }

  override async destroy(plan: DestroyPlan<VcpkgConfig>): Promise<void> {
    const $ = getPty();
    const root = vcpkgRoot(plan.currentConfig);

    await removeShellRcLines(root);
    await $.spawn(`rm -rf ${shellArg(root)}`);
    Utils.log('Kept the vcpkg binary cache in ~/.cache/vcpkg. Delete it to free the disk space it uses.');
  }
}

async function removeShellRcLines(root: string): Promise<void> {
  if (!(await FileUtils.fileExists(Utils.getPrimaryShellRc()))) {
    return;
  }

  for (const line of vcpkgShellRcLines(root)) {
    await FileUtils.removeLineFromShellRc(line);
  }
}
