import {
  ExampleConfig,
  FileUtils,
  getPty,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  PackageManager,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { UvGlobalParameter } from './global-parameter.js';
import { UvPythonVersionsParameter } from './python-versions-parameter.js';
import { UvToolsParameter } from './tools-parameter.js';
import { requiresOnMacOS } from '../../../utils/requires.js';

const UV_LOCAL_BIN = path.join(os.homedir(), '.local', 'bin');
const UV_LOCAL_BIN_PATH_EXPORT = `export PATH="$HOME/.local/bin:$PATH"`;

const schema = z.object({
  pythonVersions: z
    .array(z.string())
    .describe('Python versions to install with uv (e.g. ["3.13", "3.12"]).')
    .optional(),
  global: z
    .string()
    .describe('Python version to use by default. uv puts python and python3 for it on your PATH (uv python install --default).')
    .optional(),
  tools: z
    .array(z.string())
    .describe('Command line tools to install with uv tool install (e.g. ["ruff", "httpie"]).')
    .optional(),
})
  
  .describe('Installs uv, Astral\'s fast Python package and project manager, and manages the Python versions, the default Python and the command line tools (uv tool install, e.g. ruff or httpie) installed with it.');

export type UvConfig = z.infer<typeof schema>;

const defaultConfig: Partial<UvConfig> = {
  pythonVersions: [],
  tools: [],
}

const examplePython: ExampleConfig = {
  title: 'Install uv with Python versions',
  description: 'Install uv, pin one or more Python versions, and set one as the global default accessible as `python` on PATH.',
  configs: [{
    type: 'uv',
    pythonVersions: ['3.12', '3.11'],
    global: '3.12',
  }]
}

const exampleWithTools: ExampleConfig = {
  title: 'Install uv with Python and global tools',
  description: 'Install uv, set a global default Python, and install commonly used global CLI tools like ruff and black.',
  configs: [{
    type: 'uv',
    pythonVersions: ['3.12'],
    global: '3.12',
    tools: ['ruff', 'black', 'httpie'],
  }]
}

export class UvResource extends Resource<UvConfig> {
  getSettings(): ResourceSettings<UvConfig> {
    return {
      id: 'uv',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        pythonVersions: { stateful: new UvPythonVersionsParameter(), order: 1, primary: true, destroyItems: true },
        global: { stateful: new UvGlobalParameter(), order: 2, primary: true },
        tools: { stateful: new UvToolsParameter(), order: 3, primary: true, destroyItems: true },
      },
      dependencies: [...(Utils.isMacOS() ? ['homebrew'] : [])],
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['python', 'package-manager', 'astral'],
        homepage: 'https://docs.astral.sh/uv/',
        defaultConfig,
        exampleConfigs: {
          example1: examplePython,
          example2: exampleWithTools,
        },
      },
    };
  }

  async refresh(): Promise<Partial<UvConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('uv --version');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(): Promise<void> {
    if (Utils.isMacOS()) {
      await installOnMacOS();
    } else {
      await installOnLinux();
    }
  }

  async destroy(): Promise<void> {
    if (Utils.isMacOS()) {
      await uninstallOnMacOS();
    } else {
      await uninstallOnLinux();
    }
  }
}

async function installOnMacOS(): Promise<void> {
  const $ = getPty();
  await Utils.installViaPkgMgr('uv', undefined, PackageManager.BREW);
}

async function uninstallOnMacOS(): Promise<void> {
  const $ = getPty();
  await Utils.uninstallViaPkgMgr('uv', undefined, PackageManager.BREW);
}

async function installOnLinux(): Promise<void> {
  const $ = getPty();

  const { status: curlStatus } = await $.spawnSafe('which curl');
  if (curlStatus === SpawnStatus.ERROR) {
    await Utils.installViaPkgMgr('curl');
  }

  await fs.mkdir(UV_LOCAL_BIN, { recursive: true });

  await $.spawn('curl -LsSf https://astral.sh/uv/install.sh | sh', {
    interactive: true,
    env: { UV_NO_MODIFY_PATH: '1' },
  });

  await FileUtils.addToShellRc(UV_LOCAL_BIN_PATH_EXPORT);
}

async function uninstallOnLinux(): Promise<void> {
  const uvBin = path.join(UV_LOCAL_BIN, 'uv');
  const uvxBin = path.join(UV_LOCAL_BIN, 'uvx');

  await fs.rm(uvBin, { force: true });
  await fs.rm(uvxBin, { force: true });

  const uvDataDir = path.join(os.homedir(), '.local', 'share', 'uv');
  await fs.rm(uvDataDir, { recursive: true, force: true });

  await FileUtils.removeLineFromShellRc(UV_LOCAL_BIN_PATH_EXPORT);
}
