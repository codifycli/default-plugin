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
  HOOK_REGEX,
  RELEASE_BINARY,
  SETTING_KEY_REGEX,
  hasHook,
  hookLine,
  installKind,
  isHookShell,
  linuxReleaseAsset,
} from './atuin-utils.js';
import { AtuinSettingsParameter } from './settings-parameter.js';

const RELEASES_URL = 'https://github.com/atuinsh/atuin/releases';

const settingsSchema = z.object({
  bind_up_arrow: z.boolean().optional().describe('Open Atuin\'s search with the up arrow (true, the default). Set it to false to keep the shell\'s own up arrow and use only Ctrl-R.'),
  bind_ctrl_r: z.boolean().optional().describe('Open Atuin\'s search with Ctrl-R (true, the default).'),
  enter_accept: z.boolean().optional().describe('Enter runs the command you picked right away (true). With false, Enter puts it on the prompt so you can edit it first. Tab always puts it on the prompt.'),
  search_mode: z.enum(['prefix', 'fulltext', 'fuzzy', 'daemon-fuzzy']).optional().describe('How the search matches what you type: "fuzzy" (the default), "prefix" (commands that start with it) or "fulltext" (anywhere in the command).'),
  filter_mode: z.enum(['global', 'host', 'session', 'session-preload', 'directory', 'workspace']).optional().describe('Which commands the search starts with: "global" (every machine you sync, the default), "host" (this computer), "session" (this terminal), "directory" (run in this folder) or "workspace" (this Git repository). Ctrl-R switches while searching.'),
  style: z.enum(['auto', 'full', 'compact']).optional().describe('How the search looks: "compact" (the default), "full" (with a border and header) or "auto".'),
  inline_height: z.number().int().min(0).optional().describe('How many lines the search takes up under the prompt, e.g. 20. 0 opens it full screen.'),
  keymap_mode: z.enum(['emacs', 'vim-insert', 'vim-normal', 'auto']).optional().describe('The keys inside the search: "emacs" (the default), "vim-insert" or "vim-normal" to start in that Vim mode, or "auto" to follow your shell.'),
  show_preview: z.boolean().optional().describe('Show the whole selected command under the list when it is too long to fit.'),
  invert: z.boolean().optional().describe('Put the search box at the top, with the newest commands under it.'),
  auto_sync: z.boolean().optional().describe('Sync history with your Atuin account automatically once you have logged in (true, the default).'),
  sync_frequency: z.string().optional().describe('How often to sync, e.g. "5m" (the default), "1h" or "0" to sync after every command.'),
  sync_address: z.string().optional().describe('The sync server, for a server you host yourself, e.g. "https://atuin.example.com". Defaults to Atuin\'s own server.'),
  update_check: z.boolean().optional().describe('Check for new Atuin versions now and then (true, the default).'),
})
  .catchall(z.union([z.boolean(), z.number(), z.string()]))
  .superRefine((value, ctx) => {
    for (const key of Object.keys(value)) {
      if (!SETTING_KEY_REGEX.test(key)) {
        ctx.addIssue({ code: 'custom', message: `"${key}" isn't an Atuin setting: use a name from config.toml (enter_accept) or table.name (daemon.enabled)` });
      }
    }
  })
  .describe('Settings to write into Atuin\'s config.toml with atuin config set, e.g. { "enter_accept": false, "filter_mode": "directory" }. Settings in a table are written table.name ("daemon.enabled"). Values are true/false, numbers or text; lists like history_filter are left to the file. Settings you don\'t list are kept.');

export const schema = z.object({
  settings: settingsSchema.optional(),
  shellHook: z.boolean()
    .optional()
    .describe('Add Atuin\'s init line to your shell startup file (.zshrc or .bashrc). Without it Atuin is installed but neither records commands nor opens on Ctrl-R. Defaults to true.'),
  importHistory: z.boolean()
    .optional()
    .describe('Import the history your shell already saved (atuin import auto) when Atuin is installed, so older commands show up in the search too. Defaults to true.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/atuin/README.md' })
  .describe('Installs Atuin, which replaces your shell history with a searchable database: Ctrl-R or the up arrow opens a full screen search of every command you ran, with the folder, time and exit code. Hooks it into zsh or bash and sets its config.toml.');

export type AtuinConfig = z.infer<typeof schema>;

const defaultConfig: Partial<AtuinConfig> = {
  settings: {},
  shellHook: true,
  importHistory: true,
};

const exampleCtrlR: ExampleConfig = {
  title: 'Atuin on Ctrl-R only',
  description: 'Install Atuin with your old history imported, keep the shell\'s own up arrow, and put a picked command on the prompt to edit it before it runs.',
  configs: [{
    type: 'atuin',
    settings: {
      bind_up_arrow: false,
      enter_accept: false,
    },
  }],
};

const exampleFolders: ExampleConfig = {
  title: 'Atuin per project, with Oh My Zsh',
  description: 'Set up Oh My Zsh and Atuin with its search starting at the commands you ran in the current Git repository, in the full style with a preview.',
  configs: [
    { type: 'oh-my-zsh', plugins: ['git'] },
    {
      type: 'atuin',
      settings: {
        filter_mode: 'workspace',
        style: 'full',
        show_preview: true,
        inline_height: 25,
      },
    },
  ],
};

export class AtuinResource extends Resource<AtuinConfig> {
  getSettings(): ResourceSettings<AtuinConfig> {
    return {
      id: 'atuin',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // Atuin's init line goes at the end of the file, after Oh My Zsh and other key bindings. fzf binds Ctrl-R too
      dependencies: ['oh-my-zsh', 'fzf'],
      parameterSettings: {
        settings: { stateful: new AtuinSettingsParameter(), order: 1, primary: true },
        shellHook: { type: 'boolean', canModify: true, default: true },
        importHistory: { type: 'boolean', default: true, setting: true },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['history', 'shell-history', 'ctrl-r', 'search', 'sync', 'zsh', 'bash', 'terminal', 'commands', 'mcfly'],
        homepage: 'https://atuin.sh',
        alternatives: ['fzf'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleCtrlR,
          example2: exampleFolders,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<AtuinConfig> | null> {
    const { status } = await getPty().spawnSafe('which atuin');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    return {
      shellHook: hasHook(await readShellRcFiles()),
    };
  }

  override async create(plan: CreatePlan<AtuinConfig>): Promise<void> {
    await (Utils.isMacOS() || Utils.isArchBased() ? Utils.installViaPkgMgr('atuin') : this.installRelease());

    if (plan.desiredConfig.shellHook !== false) {
      await this.addHook();
    }

    if (plan.desiredConfig.importHistory !== false) {
      await this.importHistory();
    }
  }

  override async modify(pc: ParameterChange<AtuinConfig>, _plan: ModifyPlan<AtuinConfig>): Promise<void> {
    if (pc.name !== 'shellHook') {
      return;
    }

    await (pc.newValue === false ? this.removeHook() : this.addHook());
  }

  override async destroy(_plan: DestroyPlan<AtuinConfig>): Promise<void> {
    const $ = getPty();
    await this.removeHook();

    const { status, data } = await $.spawnSafe('command -v atuin', { interactive: true });
    const binary = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
    const realPath = binary ? await fs.realpath(binary).catch(() => binary) : '';

    switch (installKind(realPath, Utils.isArchBased())) {
      case 'homebrew':
      case 'pacman': {
        await Utils.uninstallViaPkgMgr('atuin');
        break;
      }

      case 'release': {
        await $.spawn(`rm -f ${RELEASE_BINARY}`, { requiresRoot: true });
        break;
      }

      default: {
        if (realPath) {
          Utils.log(`Leaving ${realPath}: Atuin was installed there by something other than Codify (Atuin's own installer, cargo). Remove it the way you installed it.`);
        }
      }
    }

    Utils.log('Keeping your history database and config.toml in ~/.atuin (~/.local/share/atuin and ~/.config/atuin on older installs), in case you install Atuin again.');
  }

  /**
   * The newest release from GitHub, into /usr/local/bin. Atuin is only in the newest Debian, Ubuntu and Fedora
   * releases, so the distributions' packages aren't used.
   */
  private async installRelease(): Promise<void> {
    const $ = getPty();
    if ((await $.spawnSafe('which tar')).status !== SpawnStatus.SUCCESS) {
      await Utils.installViaPkgMgr('tar');
    }

    const asset = linuxReleaseAsset();
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-atuin-'));
    try {
      const archive = path.join(temporaryDir, asset);
      await downloadFile(`${RELEASES_URL}/latest/download/${asset}`, archive);
      await $.spawn(`tar -xzf ${shellArg(archive)} -C ${shellArg(temporaryDir)}`);

      // The binary is in a folder named after the target, next to the README and changelog
      const binary = path.join(temporaryDir, asset.replace(/\.tar\.gz$/, ''), 'atuin');
      if (!(await FileUtils.fileExists(binary))) {
        throw new Error(`The newest Atuin release (${asset}) has no atuin binary where Codify expected it`);
      }

      await $.spawn(`install -m 755 ${shellArg(binary)} ${RELEASE_BINARY}`, { requiresRoot: true });
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }

  private async addHook(): Promise<void> {
    if (hasHook(await readShellRcFiles())) {
      return;
    }

    const shell = Utils.getShell();
    if (!isHookShell(shell)) {
      throw new Error(`Codify can add Atuin's init line to zsh and bash, but your shell is ${shell ?? 'unknown'}. See https://docs.atuin.sh to add it by hand, and set shellHook to false.`);
    }

    await FileUtils.addToStartupFile(hookLine(shell));
  }

  private async removeHook(): Promise<void> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasHook(await fs.readFile(file, 'utf8'))) {
        await FileUtils.removeLineFromFile(file, HOOK_REGEX);
      }
    }
  }

  private async importHistory(): Promise<void> {
    const { status, data } = await getPty().spawnSafe('atuin import auto', { interactive: true });
    if (status !== SpawnStatus.SUCCESS) {
      const reason = data.trim().split('\n').find((line) => line.startsWith('Error:'));
      Utils.log(`Atuin didn't import your shell history${reason ? ` (${reason.replace(/^Error:\s*/, '')})` : ''}. Run atuin import auto once you have some.`);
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
