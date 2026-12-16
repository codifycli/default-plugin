import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import {
  EDITOR_VARIABLES,
  RELEASE_DIR,
  RELEASE_LINK,
  STARTER_IDS,
  editorLine,
  editorRegex,
  installKind,
  isDefaultEditor,
  linuxReleaseAsset,
  nvimConfigDir,
} from './neovim-utils.js';
import { NeovimStarterParameter } from './starter-parameter.js';

const RELEASE_URL = 'https://github.com/neovim/neovim/releases/latest/download';

export const schema = z.object({
  starter: z.enum(STARTER_IDS).optional()
    .describe('A ready made configuration to put in ~/.config/nvim. "lazyvim" is LazyVim, a full IDE like setup with file search, code completion and language servers (needs Neovim 0.11.2+). "kickstart" is kickstart.nvim, one short init.lua that explains every line, for people who want to build their own. A config already in that folder is moved to ~/.config/nvim.bak first. Plugins download the first time you open Neovim, which needs git and a C compiler.'),
  defaultEditor: z.boolean().optional()
    .describe('Make Neovim the editor other programs open (git commit messages, crontab -e, sudoedit) by setting EDITOR and VISUAL to nvim in your shell startup file.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/neovim/README.md' })
  .describe('Installs Neovim, the modern Vim based terminal code editor, at its current release, and can set it up with the LazyVim or kickstart.nvim starter configuration and make it your default editor.');

export type NeovimConfig = z.infer<typeof schema>;

const defaultConfig: Partial<NeovimConfig> = {
  starter: 'lazyvim',
  defaultEditor: true,
}

const exampleLazyVim: ExampleConfig = {
  title: 'Neovim with LazyVim',
  description: 'Install the current Neovim with the LazyVim starter and make it the editor git opens for commit messages.',
  configs: [{
    type: 'neovim',
    starter: 'lazyvim',
    defaultEditor: true,
  }],
}

const exampleFull: ExampleConfig = {
  title: 'LazyVim with its search tools and icons',
  description: 'Install Neovim with LazyVim on a Mac, plus ripgrep, fd and lazygit for its file search and git screens and a Nerd Font for its icons.',
  configs: [
    { type: 'homebrew', formulae: ['ripgrep', 'fd', 'lazygit'], os: ['macOS'] },
    { type: 'nerd-fonts', fonts: ['JetBrainsMono'], os: ['macOS'] },
    { type: 'neovim', starter: 'lazyvim', defaultEditor: true, os: ['macOS'] },
  ],
}

export class NeovimResource extends Resource<NeovimConfig> {
  getSettings(): ResourceSettings<NeovimConfig> {
    return {
      id: 'neovim',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        starter: { stateful: new NeovimStarterParameter(), order: 1, primary: true },
        defaultEditor: { type: 'boolean', canModify: true, primary: true },
      },
      registry: {
        category: ResourceCategory.EDITORS_IDES,
        keywords: ['nvim', 'vim', 'vi', 'lazyvim', 'kickstart', 'terminal-editor', 'text-editor', 'lua'],
        homepage: 'https://neovim.io',
        alternatives: ['vscode', 'sublime-text'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleLazyVim,
          example2: exampleFull,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<NeovimConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which nvim');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    return { defaultEditor: isDefaultEditor(await readShellRcFiles()) };
  }

  override async create(plan: CreatePlan<NeovimConfig>): Promise<void> {
    await (Utils.isMacOS() || Utils.isArchBased() ? Utils.installViaPkgMgr('neovim') : this.installRelease());

    if (plan.desiredConfig.defaultEditor) {
      await setDefaultEditor(true);
    }
  }

  override async modify(pc: ParameterChange<NeovimConfig>, _plan: ModifyPlan<NeovimConfig>): Promise<void> {
    if (pc.name === 'defaultEditor') {
      await setDefaultEditor(Boolean(pc.newValue));
    }
  }

  override async destroy(_plan: DestroyPlan<NeovimConfig>): Promise<void> {
    const $ = getPty();
    await setDefaultEditor(false);

    const { status, data } = await $.spawnSafe('command -v nvim', { interactive: true });
    const binary = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
    const realPath = binary ? await fs.realpath(binary).catch(() => binary) : '';

    switch (installKind(realPath, Utils.isArchBased())) {
      case 'homebrew':
      case 'pacman': {
        await Utils.uninstallViaPkgMgr('neovim');
        break;
      }

      case 'release': {
        await $.spawn(`rm -rf ${RELEASE_DIR} && rm -f ${RELEASE_LINK}`, { requiresRoot: true });
        break;
      }

      default: {
        if (realPath) {
          Utils.log(`Leaving ${realPath}: Neovim was installed there by something other than Codify. Remove it the way you installed it.`);
        }
      }
    }

    const configDir = nvimConfigDir();
    if (await FileUtils.dirExists(configDir)) {
      Utils.log(`Keeping ${configDir} and your plugins in ~/.local/share/nvim, in case you install Neovim again.`);
    }
  }

  /**
   * Neovim's own build from GitHub, unpacked in /opt/nvim with a link in /usr/local/bin. Debian and Ubuntu package an
   * older Neovim than LazyVim and most plugins support (Ubuntu 24.04 ships 0.9.5, Debian 12 0.7.2), so their package
   * isn't used.
   */
  private async installRelease(): Promise<void> {
    const $ = getPty();
    if ((await $.spawnSafe('which tar')).status !== SpawnStatus.SUCCESS) {
      await Utils.installViaPkgMgr('tar');
    }

    const asset = linuxReleaseAsset();
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-neovim-'));
    try {
      const archive = path.join(temporaryDir, asset);
      await downloadFile(`${RELEASE_URL}/${asset}`, archive);
      await $.spawn(
        `rm -rf ${RELEASE_DIR} && mkdir -p ${RELEASE_DIR} && tar -xzf ${shellArg(archive)} -C ${RELEASE_DIR} --strip-components=1 && ln -sf ${RELEASE_DIR}/bin/nvim ${RELEASE_LINK}`,
        { requiresRoot: true },
      );
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }
}

async function readShellRcFiles(): Promise<string> {
  const contents: string[] = [];
  for (const file of Utils.getShellRcFiles()) {
    if (await FileUtils.fileExists(file)) {
      contents.push(await fs.readFile(file, 'utf8'));
    }
  }

  return contents.join('\n');
}

/**
 * true: replaces the EDITOR and VISUAL lines of the startup files with `export EDITOR=nvim` and `export VISUAL=nvim`.
 * false: removes them, but only when they point at Neovim (an EDITOR set to another editor stays).
 */
async function setDefaultEditor(enabled: boolean): Promise<void> {
  for (const file of Utils.getShellRcFiles()) {
    if (!(await FileUtils.fileExists(file))) {
      continue;
    }

    for (const variable of EDITOR_VARIABLES) {
      const contents = await fs.readFile(file, 'utf8');
      if (!editorRegex(variable).test(contents)) {
        continue;
      }

      if (enabled || isDefaultEditor(contents, variable)) {
        Utils.log(`Removing the ${variable} line from ${file}`);
        await FileUtils.removeLineFromFile(file, editorRegex(variable));
      }
    }
  }

  if (enabled) {
    await FileUtils.addAllToStartupFile(EDITOR_VARIABLES.map((variable) => editorLine(variable)));
  }
}
