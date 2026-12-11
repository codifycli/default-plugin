import {
  ExampleConfig,
  FileUtils,
  getPty,
  PackageManager,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { findConanInstaller } from './conan-utils.js';
import { ConanRemotesParameter } from './remotes-parameter.js';
import { requiresOnMacOS } from '../../../utils/requires.js';

export const schema = z.object({
  remotes: z
    .array(z.object({
      name: z.string().regex(/^[\w.-]+$/, 'Use letters, digits, dots, dashes and underscores').describe('The remote\'s name, e.g. "company".'),
      url: z.string().regex(/^https?:\/\/\S+$/, 'Use an http or https URL').describe('The remote\'s URL, e.g. "https://conan.example.com/artifactory/api/conan/conan-local".'),
    }).describe('A Conan remote.'))
    .describe('Conan remotes (servers Conan downloads packages from) to add, e.g. a company Artifactory. ConanCenter is there by default. Remotes you don\'t list are left alone.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/cpp/conan/README.md' })
  .describe('Installs Conan 2, the C and C++ package manager, detects a default build profile and adds package remotes.');

export type ConanConfig = z.infer<typeof schema>;

const defaultConfig: Partial<ConanConfig> = {
  remotes: [],
};

const exampleRemote: ExampleConfig = {
  title: 'Conan with a company remote',
  description: 'Install Conan and add a private Artifactory remote next to ConanCenter, for teams that publish their own packages.',
  configs: [{
    type: 'conan',
    remotes: [{ name: 'company', url: 'https://conan.example.com/artifactory/api/conan/conan-local' }],
  }],
};

const exampleProject: ExampleConfig = {
  title: 'Build a Conan project',
  description: 'Install a compiler, CMake and Conan, clone a project and install the libraries its conanfile lists.',
  configs: [
    { type: 'gcc' },
    { type: 'cmake', ninja: true },
    { type: 'conan' },
    { type: 'git-repository', repository: 'git@github.com:org/my-cpp-app.git', directory: '~/projects/my-cpp-app' },
    { type: 'project-install', directory: '~/projects/my-cpp-app', packageManagers: ['conan'] },
  ],
};

export class ConanResource extends Resource<ConanConfig> {
  getSettings(): ResourceSettings<ConanConfig> {
    return {
      id: 'conan',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // conan profile detect reads the compiler, and uv or pipx install conan on Linux.
      dependencies: ['gcc', 'llvm', 'cmake', 'uv', 'pip'],
      parameterSettings: {
        remotes: { stateful: new ConanRemotesParameter(), order: 1, primary: true },
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['c', 'c++', 'cpp', 'libraries', 'conancenter', 'jfrog', 'artifactory'],
        homepage: 'https://conan.io',
        defaultConfig,
        exampleConfigs: {
          example1: exampleRemote,
          example2: exampleProject,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<ConanConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('conan --version');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  override async create(): Promise<void> {
    const $ = getPty();

    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr('conan', undefined, PackageManager.BREW);
    } else {
      await installOnLinux();
    }

    // Writes ~/.conan2/profiles/default from the compiler it finds. --exist-ok keeps a profile you already have.
    await $.spawn('conan profile detect --exist-ok', { interactive: true });
  }

  override async destroy(): Promise<void> {
    const $ = getPty();

    if (Utils.isMacOS()) {
      await Utils.uninstallViaPkgMgr('conan', undefined, PackageManager.BREW);
    } else {
      const uv = await $.spawnSafe('uv tool list', { interactive: true });
      const pipx = await $.spawnSafe('pipx list --short', { interactive: true });
      const installer = findConanInstaller(
        uv.status === SpawnStatus.SUCCESS ? uv.data : '',
        pipx.status === SpawnStatus.SUCCESS ? pipx.data : '',
      );

      if (!installer) {
        throw new Error('conan was not installed with uv or pipx, so Codify can\'t remove it. Uninstall it the way you installed it (for example pip uninstall conan).');
      }

      await $.spawn(`${installer} ${installer === 'uv' ? 'tool uninstall' : 'uninstall'} conan`, { interactive: true });
    }

    Utils.log('Kept ~/.conan2 (profiles, remotes and the package cache). Delete it to remove them.');
  }
}

/** Conan is a Python app: install it in its own environment with uv when it's there, otherwise with pipx. */
async function installOnLinux(): Promise<void> {
  const $ = getPty();

  const uv = await $.spawnSafe('command -v uv', { interactive: true });
  if (uv.status === SpawnStatus.SUCCESS) {
    await $.spawn('uv tool install conan', { interactive: true });
  } else {
    const pipx = await $.spawnSafe('command -v pipx', { interactive: true });
    if (pipx.status !== SpawnStatus.SUCCESS) {
      Utils.log('Installing pipx to install conan in its own Python environment.');
      await Utils.installViaPkgMgr('pipx', { [PackageManager.PACMAN]: { packageName: 'python-pipx' } });
    }

    await $.spawn('pipx install conan', { interactive: true });
  }

  // uv and pipx put conan in ~/.local/bin, which isn't on PATH in every shell.
  const onPath = await $.spawnSafe('command -v conan', { interactive: true });
  if (onPath.status !== SpawnStatus.SUCCESS) {
    Utils.log(`Adding ~/.local/bin to PATH in ${Utils.getPrimaryShellRc()} so the conan command is found.`);
    await FileUtils.addToShellRc('export PATH="$HOME/.local/bin:$PATH"');
  }
}
