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
import * as fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import {
  PLUGIN_REGEX,
  PREFIX_REGEX,
  TPM_REPO,
  TmuxSettings,
  configPath,
  isOnlyBlock,
  parseBlock,
  pluginFolder,
  pluginsDir,
  renderBlock,
  replaceBlock,
  tildePath,
} from './tmux-utils.js';

export const schema = z.object({
  prefix: z.string().regex(PREFIX_REGEX).optional()
    .describe('The prefix key you press before every tmux shortcut, e.g. "C-a" for Ctrl-A or "C-Space". tmux uses C-b (Ctrl-B) when this is left out.'),
  mouse: z.boolean().optional()
    .describe('Use the mouse in tmux: click a pane to select it, drag borders to resize and scroll back with the wheel.'),
  baseIndex: z.number().int().min(0).max(1).optional()
    .describe('Number windows and panes from 1 instead of 0, so the first window is on the 1 key next to the prefix. 0 or 1.'),
  historyLimit: z.number().int().min(100).max(10_000_000).optional()
    .describe('How many lines of output each pane keeps for scrolling back. tmux keeps 2000 by default, e.g. 50000.'),
  viMode: z.boolean().optional()
    .describe('Use vi keys (h j k l, / to search, v to select) in copy mode instead of emacs keys.'),
  extraConfig: z.string().optional()
    .describe('More tmux.conf lines, written as is inside Codify\'s block, e.g. "set -g default-terminal \\"tmux-256color\\"\\nset -g renumber-windows on".')
    .meta({ title: 'Extra config' }),
  plugins: z.array(z.string().regex(PLUGIN_REGEX).describe('A GitHub repository, e.g. "tmux-plugins/tmux-resurrect".'))
    .optional()
    .describe('tmux plugins to install with TPM, the tmux plugin manager, e.g. ["tmux-plugins/tmux-sensible", "tmux-plugins/tmux-resurrect", "tmux-plugins/tmux-continuum"]. TPM is installed when the list isn\'t empty.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/tmux/README.md' })
  .describe('Installs tmux, the terminal multiplexer (split panes, windows and sessions that keep running after you disconnect), and writes its settings and TPM plugins to ~/.tmux.conf.');

export type TmuxConfig = z.infer<typeof schema>;

const SETTINGS = ['prefix', 'mouse', 'baseIndex', 'historyLimit', 'viMode', 'extraConfig', 'plugins'] as const;

const defaultConfig: Partial<TmuxConfig> = {
  mouse: true,
  baseIndex: 1,
  historyLimit: 50_000,
  plugins: [],
}

const exampleFriendly: ExampleConfig = {
  title: 'tmux with friendlier defaults',
  description: 'Install tmux with Ctrl-A as the prefix, mouse support, windows numbered from 1 and a longer scrollback.',
  configs: [{
    type: 'tmux',
    prefix: 'C-a',
    mouse: true,
    baseIndex: 1,
    historyLimit: 50_000,
  }],
}

const exampleSessions: ExampleConfig = {
  title: 'tmux sessions that survive a restart',
  description: 'Install tmux with TPM and the resurrect and continuum plugins, which save your sessions every 15 minutes and bring them back after a reboot.',
  configs: [{
    type: 'tmux',
    mouse: true,
    viMode: true,
    plugins: ['tmux-plugins/tmux-sensible', 'tmux-plugins/tmux-resurrect', 'tmux-plugins/tmux-continuum'],
    extraConfig: "set -g @continuum-restore 'on'",
  }],
}

export class TmuxResource extends Resource<TmuxConfig> {
  getSettings(): ResourceSettings<TmuxConfig> {
    return {
      id: 'tmux',
      requires: { macOS: ['homebrew'], linux: ['git'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        prefix: { type: 'string', canModify: true, primary: true },
        mouse: { type: 'boolean', canModify: true, primary: true },
        baseIndex: { type: 'number', canModify: true },
        historyLimit: { type: 'number', canModify: true },
        viMode: { type: 'boolean', canModify: true },
        extraConfig: { type: 'string', canModify: true },
        // The block in tmux.conf is Codify's, so a plugin taken out of the list is uninstalled
        plugins: { type: 'array', canModify: true, primary: true, filterInStatelessMode: false },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['terminal-multiplexer', 'tmux-conf', 'tpm', 'split-panes', 'sessions', 'ssh', 'terminal', 'screen'],
        homepage: 'https://github.com/tmux/tmux/wiki',
        defaultConfig,
        exampleConfigs: {
          example1: exampleFriendly,
          example2: exampleSessions,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<TmuxConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which tmux');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    const file = tmuxConfPath();
    const contents = (await FileUtils.fileExists(file)) ? await fs.readFile(file, 'utf8') : '';
    return parseBlock(contents);
  }

  override async create(plan: CreatePlan<TmuxConfig>): Promise<void> {
    await Utils.installViaPkgMgr('tmux');
    await writeSettings(plan.desiredConfig);
    await installPlugins(plan.desiredConfig.plugins ?? []);
  }

  override async modify(pc: ParameterChange<TmuxConfig>, plan: ModifyPlan<TmuxConfig>): Promise<void> {
    // The whole block is written from the config every time, so the order of the changes doesn't matter
    await writeSettings(plan.desiredConfig);

    if (pc.name === 'plugins') {
      const desired = (pc.newValue as string[] | undefined) ?? [];
      const previous = (pc.previousValue as string[] | undefined) ?? [];
      await removePlugins(previous.filter((p) => !desired.includes(p)), desired.length === 0);
      await installPlugins(desired);
    }
  }

  override async destroy(plan: DestroyPlan<TmuxConfig>): Promise<void> {
    const file = tmuxConfPath();
    if (await FileUtils.fileExists(file)) {
      const contents = await fs.readFile(file, 'utf8');
      if (isOnlyBlock(contents)) {
        Utils.log(`Removing ${file}: it only held Codify's tmux settings`);
        await fs.rm(file);
      } else {
        Utils.log(`Removing Codify's tmux settings from ${file}. Your own lines are kept.`);
        await fs.writeFile(file, replaceBlock(contents, null));
      }
    }

    await removePlugins(plan.currentConfig.plugins ?? [], true, file);
    await Utils.uninstallViaPkgMgr('tmux');
  }
}

function tmuxConfPath(): string {
  return configPath(os.homedir(), (f) => fsSync.existsSync(f), process.env.XDG_CONFIG_HOME);
}

async function writeSettings(config: Partial<TmuxConfig>): Promise<void> {
  const file = tmuxConfPath();
  const settings: TmuxSettings = {};
  for (const key of SETTINGS) {
    if (config[key] !== undefined) {
      (settings as Record<string, unknown>)[key] = config[key];
    }
  }

  const tpmScript = tildePath(os.homedir(), path.join(pluginsDir(os.homedir(), file), 'tpm', 'tpm'));
  const contents = (await FileUtils.fileExists(file)) ? await fs.readFile(file, 'utf8') : '';
  const updated = replaceBlock(contents, renderBlock(settings, tpmScript));
  if (updated === contents) {
    return;
  }

  Utils.log(`Writing Codify's tmux settings to ${file}`);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, updated);

  // A running tmux server picks the change up right away. Without one, there is nothing to reload.
  const $ = getPty();
  await $.spawnSafe(`tmux source-file ${shellArg(file)}`, { interactive: true });
}

/** Clones TPM when it's missing and has it install the plugins listed in tmux.conf. No tmux server is needed. */
async function installPlugins(plugins: string[]): Promise<void> {
  if (plugins.length === 0) {
    return;
  }

  const $ = getPty();
  const tpmDir = path.join(pluginsDir(os.homedir(), tmuxConfPath()), 'tpm');
  if (!(await FileUtils.dirExists(tpmDir))) {
    await fs.mkdir(path.dirname(tpmDir), { recursive: true });
    await $.spawn(`git clone --depth 1 ${TPM_REPO} ${shellArg(tpmDir)}`, { interactive: true });
  }

  await $.spawn(shellArg(path.join(tpmDir, 'bin', 'install_plugins')), { interactive: true });
}

/** Deletes the folders TPM cloned the plugins into, and TPM itself when no plugin is left */
async function removePlugins(plugins: string[], removeTpm: boolean, file = tmuxConfPath()): Promise<void> {
  const dir = pluginsDir(os.homedir(), file);
  for (const plugin of plugins) {
    const folder = pluginFolder(plugin);
    if (folder && folder !== 'tpm') {
      await fs.rm(path.join(dir, folder), { recursive: true, force: true });
    }
  }

  if (removeTpm && plugins.length > 0) {
    await fs.rm(path.join(dir, 'tpm'), { recursive: true, force: true });
  }
}
