import { CreatePlan, ExampleConfig, FileUtils, Resource, ResourceSettings, SpawnStatus, Utils as CoreUtils, getPty, z, Utils, PackageManager } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { AsdfPluginsParameter } from './plugins-parameter.js';
import { requiresOnMacOS } from '../../utils/requires.js';
import { shellArg } from '../../utils/shell-escape.js';

const schema = z.object({
  plugins: z
    .array(z.string())
    .describe('Plugins to add (e.g. ["nodejs", "python"]). The asdf plugin index (https://github.com/asdf-vm/asdf-plugins) lists them all.')
    .optional()
})
  .describe('Installs asdf, the version manager for Node.js, Python, Ruby, Go and hundreds of other tools (one plugin per tool), and adds the plugins you list.');

export type AsdfConfig = z.infer<typeof schema>

const defaultConfig: Partial<AsdfConfig> = {
  plugins: [],
}

const exampleNodePython: ExampleConfig = {
  title: 'Node.js and Python via asdf',
  description: 'Install asdf with plugins for Node.js and Python, a common setup for web and scripting work.',
  configs: [{
    type: 'asdf',
    plugins: ['nodejs', 'python'],
  }]
}

const exampleFullInstall: ExampleConfig = {
  title: 'Full asdf setup: install, plugin and version',
  description: 'Install asdf, add the Node.js plugin and install a specific Node.js version, starting from nothing.',
  configs: [
    {
      type: 'asdf',
      plugins: ['nodejs'],
    },
    {
      type: 'asdf-plugin',
      plugin: 'nodejs',
    },
    {
      type: 'asdf-install',
      plugin: 'nodejs',
      versions: ['22.0.0'],
    },
  ]
}

export class AsdfResource extends Resource<AsdfConfig> {
  getSettings(): ResourceSettings<AsdfConfig> {
    return {
      id: 'asdf',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        plugins: { stateful: new AsdfPluginsParameter(), primary: true, destroyItems: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['version-manager', 'node', 'python', 'ruby', 'go'],
        homepage: 'https://asdf-vm.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleNodePython,
          example2: exampleFullInstall,
        },
      },
    }
  }

  async refresh(parameters: Partial<AsdfConfig>): Promise<Partial<AsdfConfig> | Partial<AsdfConfig>[] | null> {
    const $ = getPty();

    const { status } = await $.spawnSafe('which asdf');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(plan: CreatePlan<AsdfConfig>): Promise<void> {
    const $ = getPty();

    if (Utils.isMacOS()) {
      if (!(await Utils.isHomebrewInstalled())) {
        throw new Error('Homebrew is not installed. Please install Homebrew before installing asdf.');
      }

      await Utils.installViaPkgMgr('asdf', undefined, PackageManager.BREW);
    }

    if (Utils.isLinux()) {
      const curlCheck = await $.spawnSafe('which curl');
      if (curlCheck.status === SpawnStatus.ERROR) {
        await CoreUtils.installViaPkgMgr('curl');
      }

      // Extract latest version from GitHub's /releases/latest redirect — avoids API rate limits
      const { data: locationData } = await $.spawn(
        "curl -sI https://github.com/asdf-vm/asdf/releases/latest | grep -i 'location:' | sed 's|.*/tag/||' | tr -d '\\r\\n'"
      );
      const latestVersion = locationData.trim();
      if (!latestVersion) {
        throw new Error('Failed to determine the latest asdf version from GitHub. Check network connectivity.');
      }

      // Create .asdf directory if it doesn't exist
      const asdfDir = path.join(os.homedir(), '.local', 'bin');
      await fs.mkdir(asdfDir, { recursive: true });
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-asdf'));
      const arch = (await Utils.isArmArch()) ? 'arm64' : 'amd64';

      // Download and extract asdf
      await $.spawn(`curl -Lo ${shellArg(path.join(tmpDir, 'asdf.tar.gz'))} ${shellArg(`https://github.com/asdf-vm/asdf/releases/download/${latestVersion}/asdf-${latestVersion}-linux-${arch}.tar.gz`)}`, { cwd: tmpDir });
      await $.spawn(`tar -xzf ${shellArg(path.join(tmpDir, 'asdf.tar.gz'))} -C ${shellArg(asdfDir)}`, { cwd: tmpDir });
      await fs.chmod(path.join(asdfDir, 'asdf'), 0o755);

      await fs.rm(tmpDir, { recursive: true, force: true });

      await FileUtils.addPathToShellRc(path.join(os.homedir(), '.local', 'bin'), true);
    }

    // eslint-disable-next-line no-template-curly-in-string
    await FileUtils.addToShellRc('export PATH="${ASDF_DATA_DIR:-$HOME/.asdf}/shims:$PATH"')
  }

  async destroy(): Promise<void> {
    const $ = getPty();

    const asdfDir = (await $.spawn('which asdf', { interactive: true })).data;
    if (Utils.isMacOS() && asdfDir.includes('homebrew')) {
      if (!(await Utils.isHomebrewInstalled())) {
        return;
      }

      await Utils.uninstallViaPkgMgr('asdf', undefined, PackageManager.BREW);
    } else {
      await fs.rm(asdfDir, { recursive: true, force: true });
    }

    // eslint-disable-next-line no-template-curly-in-string
    await FileUtils.removeLineFromShellRc('export PATH="${ASDF_DATA_DIR:-$HOME/.asdf}/shims:$PATH"')
    await fs.rm(path.join(os.homedir(), '.asdf'), { recursive: true, force: true });
  }

}
