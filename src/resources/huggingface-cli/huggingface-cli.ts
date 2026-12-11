import { FileUtils, getPty, PackageManager, Resource, ResourceSettings, SpawnStatus, Utils, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { requiresOnLinux, requiresOnMacOS } from '../../utils/requires.js';
import { exampleHuggingfaceFinetune } from './examples.js';
import { HF_INSTALLER_ARGS, HF_INSTALLER_URL, HF_INSTALLER_MARKER, hfInstallMethod, venvFromHfPath } from './hf-install.js';
import { runInstallScript } from '../../utils/download.js';

export const schema = z.object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/huggingface-cli/README.md' })
  .describe('Installs the Hugging Face CLI (hf), which downloads models and datasets from the Hugging Face Hub and uploads your own.');

export type HuggingfaceCliConfig = z.infer<typeof schema>;

export class HuggingfaceCliResource extends Resource<HuggingfaceCliConfig> {
  getSettings(): ResourceSettings<HuggingfaceCliConfig> {
    return {
      id: 'huggingface-cli',
      requires: [...requiresOnMacOS('homebrew'), ...requiresOnLinux('curl')],
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: [...Utils.isMacOS() ? ['homebrew'] : []],
      registry: {
        category: ResourceCategory.AI_TOOLS,
        keywords: ['hf', 'hugging-face', 'models', 'datasets', 'llm', 'hub'],
        homepage: 'https://huggingface.co/docs/huggingface_hub/en/guides/cli',
        defaultConfig: {},
        exampleConfigs: {
          example1: {
            title: 'Install the Hugging Face CLI and sign in',
            description: 'Install hf and sign in to your Hugging Face account in the browser, so it can download private and gated models.',
            configs: [
              { type: 'huggingface-cli' },
              { type: 'huggingface-cli-auth' },
            ],
          },
          example2: exampleHuggingfaceFinetune,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<HuggingfaceCliConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which hf');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  override async create(): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr('hf', undefined, PackageManager.BREW);
      return;
    }

    await this.installOnLinux();
  }

  override async destroy(): Promise<void> {
    const $ = getPty();

    const { data: hfPath, status } = await $.spawnSafe('command -v hf', { interactive: true });
    if (status !== SpawnStatus.SUCCESS) {
      return;
    }

    const linkPath = hfPath.trim().split('\n').at(-1)!.trim();
    const resolvedPath = await fs.realpath(linkPath).catch(() => linkPath);
    const venv = venvFromHfPath(resolvedPath);
    const hasMarker = venv ? await FileUtils.fileExists(path.join(venv, HF_INSTALLER_MARKER)) : false;

    switch (hfInstallMethod(resolvedPath, hasMarker)) {
      case 'brew': {
        await Utils.uninstallViaPkgMgr('hf', undefined, PackageManager.BREW);
        break;
      }

      case 'installer': {
        await fs.rm(venv!, { recursive: true, force: true });
        await fs.rm(linkPath, { force: true });
        break;
      }

      case 'other': {
        Utils.log(`Left hf at ${linkPath} in place: it wasn't installed by Homebrew or the Hugging Face installer (pip or uv perhaps). Uninstall it the way it was installed.`);
        return;
      }
    }

    Utils.log('Your Hugging Face login and downloaded files in ~/.cache/huggingface were kept. Remove them with `rm -rf ~/.cache/huggingface`.');
  }

  private async installOnLinux(): Promise<void> {
    const $ = getPty();


    // The installer creates a Python virtual environment. Debian and Ubuntu ship venv in a separate package, Arch's
    // python package has it.
    if ((await $.spawnSafe('python3 -m venv --help')).status !== SpawnStatus.SUCCESS) {
      await Utils.installViaPkgMgr(Utils.isDebianBased() ? 'python3-venv' : 'python3', { [PackageManager.PACMAN]: { packageName: 'python' } });
    }

    // --no-modify-path: Codify adds ~/.local/bin to PATH itself when it's missing, so it says which file it changed.
    await runInstallScript(HF_INSTALLER_URL, { shell: 'bash', args: [...HF_INSTALLER_ARGS, '--no-modify-path'], interactive: true });

    if ((await $.spawnSafe('which hf', { interactive: true })).status !== SpawnStatus.SUCCESS) {
      const binDir = path.join(os.homedir(), '.local', 'bin');
      await FileUtils.addPathToShellRc(binDir, true);
      Utils.log(`Added ${binDir}, where hf is installed, to PATH in ${Utils.getPrimaryShellRc()}.`);
    }
  }
}
