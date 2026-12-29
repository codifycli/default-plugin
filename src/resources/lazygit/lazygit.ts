import {
  ExampleConfig,
  PackageManager,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import * as fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { githubApiHeaders } from '../../utils/github-api-headers.js';
import { shellArg } from '../../utils/shell-escape.js';
import { LazygitConfigParameter } from './config-parameter.js';
import { RELEASES_URL, RELEASE_BINARY, linuxReleaseAssets, versionFromTagUrl } from './lazygit-utils.js';

export const schema = z.object({
  config: z.record(z.string(), z.unknown().describe('A setting, or a group of settings, as config.yml writes it.'))
    .optional()
    .describe('Settings to merge into lazygit\'s config.yml, in the file\'s own shape, e.g. { "gui": { "nerdFontsVersion": "3", "showIcons": true }, "os": { "editPreset": "vscode" }, "git": { "autoFetch": false } }. Settings you don\'t list, and comments, are kept. See https://github.com/jesseduffield/lazygit/blob/master/docs/Config.md for every setting.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/lazygit/README.md' })
  .describe('Installs lazygit, the terminal UI for Git (stage lines, commit, rebase, resolve conflicts and push with single keys), and writes its settings in config.yml.');

export type LazygitConfig = z.infer<typeof schema>;

const defaultConfig: Partial<LazygitConfig> = {
  config: {},
};

const exampleEditor: ExampleConfig = {
  title: 'lazygit that opens files in VS Code',
  description: 'Install lazygit, open files in VS Code when you press e, and keep it from fetching in the background.',
  configs: [{
    type: 'lazygit',
    config: {
      os: { editPreset: 'vscode' },
      git: { autoFetch: false },
    },
  }],
};

const exampleIcons: ExampleConfig = {
  title: 'lazygit with file icons',
  description: 'Install a Nerd Font and lazygit with file icons, plus an lg alias to open it.',
  configs: [
    { type: 'nerd-fonts', fonts: ['JetBrainsMono'] },
    {
      type: 'lazygit',
      config: {
        gui: { nerdFontsVersion: '3', showFileTree: true },
      },
    },
    { type: 'alias', alias: 'lg', value: 'lazygit' },
  ],
};

export class LazygitResource extends Resource<LazygitConfig> {
  getSettings(): ResourceSettings<LazygitConfig> {
    return {
      id: 'lazygit',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'], linux: ['git'] },
      schema,
      parameterSettings: {
        config: { stateful: new LazygitConfigParameter(), order: 1, primary: true },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.GIT_GITHUB,
        keywords: ['git', 'tui', 'terminal', 'git-client', 'rebase', 'staging', 'merge-conflicts', 'jesseduffield'],
        homepage: 'https://github.com/jesseduffield/lazygit',
        defaultConfig,
        exampleConfigs: {
          example1: exampleEditor,
          example2: exampleIcons,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<LazygitConfig> | null> {
    const { status } = await getPty().spawnSafe('lazygit --version');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  override async create(): Promise<void> {
    if ((await getPty().spawnSafe('lazygit --version', { interactive: true })).status === SpawnStatus.SUCCESS) {
      Utils.log('Skipping installing lazygit because it was already installed. Codify only writes its settings.');
      return;
    }

    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr('lazygit', undefined, PackageManager.BREW);
    } else if (Utils.isArchBased()) {
      await Utils.installViaPkgMgr('lazygit');
    } else {
      await installRelease();
    }
  }

  override async destroy(): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.uninstallViaPkgMgr('lazygit', undefined, PackageManager.BREW);
    } else if (Utils.isArchBased()) {
      await Utils.uninstallViaPkgMgr('lazygit');
    } else if (fsSync.existsSync(RELEASE_BINARY)) {
      await getPty().spawn(`rm -f ${RELEASE_BINARY}`, { requiresRoot: true });
    }

    const { status, data } = await getPty().spawnSafe('command -v lazygit', { interactive: true });
    if (status === SpawnStatus.SUCCESS && data.trim()) {
      Utils.log(`Leaving ${data.trim().split('\n').at(-1)!.trim()}: it was installed by something other than Codify (your package manager or go install, for example). Remove it the way you installed it.`);
    }
  }
}

/** The newest version, from the page GitHub redirects releases/latest to (no API call, so no rate limit) */
async function latestVersion(): Promise<string> {
  try {
    const response = await fetch(`${RELEASES_URL}/latest`, { redirect: 'manual' });
    const version = versionFromTagUrl(response.headers.get('location'));
    if (version) {
      return version;
    }
  } catch {
    // Fall back to the API below
  }

  const response = await fetch('https://api.github.com/repos/jesseduffield/lazygit/releases/latest', { headers: githubApiHeaders() });
  if (!response.ok) {
    throw new Error(`Unable to find the newest lazygit release (${response.status})`);
  }

  const { tag_name: tag } = await response.json() as { tag_name: string };
  return tag.replace(/^v/, '');
}

/**
 * The newest release from GitHub, into /usr/local/bin: lazygit is only packaged by the newest Debian, Ubuntu and
 * Fedora releases, and its README points everyone else to the release archives.
 */
async function installRelease(): Promise<void> {
  const $ = getPty();
  if ((await $.spawnSafe('which tar')).status !== SpawnStatus.SUCCESS) {
    await Utils.installViaPkgMgr('tar');
  }

  const version = await latestVersion();
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-lazygit-'));
  try {
    const archive = path.join(temporaryDir, 'lazygit.tar.gz');
    let lastError: unknown;
    let downloaded = false;
    for (const asset of linuxReleaseAssets(version)) {
      try {
        await downloadFile(`${RELEASES_URL}/download/v${version}/${asset}`, archive);
        downloaded = true;
        break;
      } catch (error) {
        lastError = error;
      }
    }

    if (!downloaded) {
      throw lastError instanceof Error ? lastError : new Error(`Unable to download lazygit ${version}`);
    }

    await $.spawn(`tar -xzf ${shellArg(archive)} -C ${shellArg(temporaryDir)} lazygit`);
    await $.spawn(`install -m 755 ${shellArg(path.join(temporaryDir, 'lazygit'))} ${RELEASE_BINARY}`, { requiresRoot: true });
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}
