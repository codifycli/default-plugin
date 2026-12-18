import {
  ExampleConfig,
  FileUtils,
  getPty,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  PackageManager,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import os from 'node:os';
import path from 'node:path';

import { globalVersionSchema, versionsArraySchema } from '../../../utils/version-aliases.js';
import { GoenvGlobalParameter } from './global-parameter.js';
import { GoPackagesParameter, goPackageSchema } from './go-packages-parameter.js';
import { GoVersionsParameter } from './go-versions-parameter.js';

const GOENV_ROOT = path.join(os.homedir(), '.goenv');
const GOENV_ROOT_EXPORT = 'export GOENV_ROOT="$HOME/.goenv"';
const GOENV_PATH_EXPORT = 'export PATH="$GOENV_ROOT/bin:$PATH"';
const GOENV_INIT = 'eval "$(goenv init -)"';

const schema = z
  .object({
    goVersions: versionsArraySchema(['latest'], 'Go versions to install (e.g. ["1.23.4", "1.22.10"]).')
      .optional(),
    global: globalVersionSchema(['latest'], 'Go version goenv uses by default (goenv global).')
      .optional(),
    packages: z
      .array(goPackageSchema)
      .optional()
      .describe('Programs to install with go install using the global Go version, e.g. ["golang.org/x/tools/gopls@latest", "github.com/go-delve/delve/cmd/dlv@latest"]. Only the listed programs are managed.'),
  })
  .describe('Installs goenv, the Go version manager, installs the Go versions you list, sets the global one and installs Go programs with go install (e.g. gopls, delve, golangci-lint).');

export type GoenvConfig = z.infer<typeof schema>;

const defaultConfig: Partial<GoenvConfig> = {
  goVersions: [],
};

const exampleBasic: ExampleConfig = {
  title: 'Install goenv with a global Go version',
  description: 'Install goenv, download Go 1.22.0, and set it as the default global version.',
  configs: [
    {
      type: 'goenv',
      goVersions: ['1.22.0'],
      global: '1.22.0',
    },
  ],
};

const exampleTools: ExampleConfig = {
  title: 'Go with developer tools',
  description: 'Install the latest Go with goenv along with gopls, Delve and golangci-lint, so editors and linters work out of the box.',
  configs: [
    {
      type: 'goenv',
      goVersions: ['latest'],
      global: 'latest',
      packages: [
        'golang.org/x/tools/gopls@latest',
        'github.com/go-delve/delve/cmd/dlv@latest',
        'github.com/golangci/golangci-lint/v2/cmd/golangci-lint@latest',
      ],
    },
  ],
};

export class GoenvResource extends Resource<GoenvConfig> {
  getSettings(): ResourceSettings<GoenvConfig> {
    return {
      id: 'goenv',
      requires: { macOS: ['homebrew'], linux: ['git', 'curl'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        goVersions: { stateful: new GoVersionsParameter(), order: 1, primary: true, destroyItems: true },
        global: { stateful: new GoenvGlobalParameter(), order: 2, primary: true },
        packages: { stateful: new GoPackagesParameter(), order: 3, primary: true, destroyItems: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['go', 'golang', 'version-manager'],
        homepage: 'https://github.com/go-nv/goenv',
        alternatives: ['asdf'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleTools,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<GoenvConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('goenv --version');
    if (status === SpawnStatus.SUCCESS) return {};

    // goenv may be installed via git clone but not yet on PATH in the current session
    const { status: binStatus } = await $.spawnSafe(
      `test -f ${path.join(GOENV_ROOT, 'bin', 'goenv')}`
    );
    return binStatus === SpawnStatus.SUCCESS ? {} : null;
  }

  override async create(): Promise<void> {
    if (Utils.isMacOS()) {
      await installOnMacOS();
    } else {
      await installOnLinux();
    }
  }

  override async destroy(): Promise<void> {
    if (Utils.isMacOS()) {
      await uninstallOnMacOS();
    } else {
      await uninstallOnLinux();
    }
  }
}

async function installOnMacOS(): Promise<void> {
  const $ = getPty();
  await Utils.installViaPkgMgr('goenv', undefined, PackageManager.BREW);
  await FileUtils.addToShellRc(GOENV_INIT);
}

async function installOnLinux(): Promise<void> {
  await Utils.installViaPkgMgr('git');

  const $ = getPty();
  await $.spawn(`git clone https://github.com/go-nv/goenv.git ${GOENV_ROOT}`, {
    interactive: true,
  });

  await FileUtils.addAllToShellRc([GOENV_ROOT_EXPORT, GOENV_PATH_EXPORT, GOENV_INIT]);
}

async function uninstallOnMacOS(): Promise<void> {
  await Utils.uninstallViaPkgMgr('goenv', undefined, PackageManager.BREW);
  await removeGoenvRoot();

  await removeGoenvFromShellRc([GOENV_INIT]);
}

async function uninstallOnLinux(): Promise<void> {
  await removeGoenvRoot();
  await removeGoenvFromShellRc([GOENV_ROOT_EXPORT, GOENV_PATH_EXPORT, GOENV_INIT]);
}

// goenv keeps Go's module cache in ~/.goenv/shared/go-mod, and Go makes its files and folders read-only. Make them
// writable first (what `go clean -modcache` does), otherwise rm fails on every file and leaves ~/.goenv behind.
async function removeGoenvRoot(): Promise<void> {
  const $ = getPty();
  await $.spawnSafe(`chmod -R u+w ${GOENV_ROOT} 2>/dev/null; rm -rf ${GOENV_ROOT}`);
}

async function removeGoenvFromShellRc(lines: string[]): Promise<void> {
  const shellRc = Utils.getPrimaryShellRc();
  if (!(await FileUtils.fileExists(shellRc))) {
    return;
  }
  for (const line of lines) {
    await FileUtils.removeLineFromShellRc(line);
  }
}
