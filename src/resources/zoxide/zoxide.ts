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
  COMMAND_REGEX,
  DEFAULT_COMMAND,
  HOOK_REGEX,
  RELEASE_BINARY,
  dataDirectory,
  hasHook,
  hookLine,
  installKind,
  isHookShell,
  linuxReleaseAsset,
  readCommand,
  versionFromReleaseUrl,
} from './zoxide-utils.js';

const RELEASES_URL = 'https://github.com/ajeetdsouza/zoxide/releases';

export const schema = z.object({
  command: z.string()
    .regex(COMMAND_REGEX)
    .optional()
    .describe('The name of the jump command (zoxide init --cmd). "z" (the default) gives you z and zi next to cd. "cd" replaces cd itself, so cd foo jumps to the best match for foo and cdi opens the interactive picker.'),
  shellHook: z.boolean()
    .optional()
    .describe('Add zoxide\'s init line to your shell startup file (.zshrc or .bashrc). Without it zoxide is installed but neither learns folders nor defines the z command. Defaults to true.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/zoxide/README.md' })
  .describe('Installs zoxide, a smarter cd that remembers the folders you visit so z proj jumps straight to ~/code/my-project, and hooks it into zsh or bash. Can replace cd itself.');

export type ZoxideConfig = z.infer<typeof schema>;

const defaultConfig: Partial<ZoxideConfig> = {
  command: DEFAULT_COMMAND,
  shellHook: true,
};

const exampleZ: ExampleConfig = {
  title: 'zoxide with the z command',
  description: 'Install zoxide and hook it into your shell, so z followed by part of a folder name jumps to the folder you use most that matches.',
  configs: [{
    type: 'zoxide',
    command: 'z',
  }],
};

const exampleCd: ExampleConfig = {
  title: 'Replace cd with zoxide, with a picker',
  description: 'Install fzf and zoxide set up as cd, so cd still works as before, cd with part of a name jumps anywhere and cdi lets you pick from a list.',
  configs: [
    { type: 'fzf' },
    { type: 'zoxide', command: 'cd' },
  ],
};

export class ZoxideResource extends Resource<ZoxideConfig> {
  getSettings(): ResourceSettings<ZoxideConfig> {
    return {
      id: 'zoxide',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // zoxide's docs ask for its init line at the end of the file, after compinit (Oh My Zsh) and other key bindings
      dependencies: ['oh-my-zsh', 'fzf'],
      parameterSettings: {
        command: { type: 'string', canModify: true, default: DEFAULT_COMMAND, primary: true },
        shellHook: { type: 'boolean', canModify: true, default: true },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['cd', 'autojump', 'z', 'jump', 'navigation', 'folders', 'directories', 'zsh', 'bash', 'terminal'],
        homepage: 'https://github.com/ajeetdsouza/zoxide',
        defaultConfig,
        exampleConfigs: {
          example1: exampleZ,
          example2: exampleCd,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<ZoxideConfig> | null> {
    const { status } = await getPty().spawnSafe('which zoxide');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    const contents = await readShellRcFiles();
    const hooked = hasHook(contents);
    return {
      shellHook: hooked,
      // Without the init line there is no command, so the config's own value counts
      ...(hooked ? { command: readCommand(contents) } : {}),
    };
  }

  override async create(plan: CreatePlan<ZoxideConfig>): Promise<void> {
    await (Utils.isMacOS() || Utils.isArchBased() ? Utils.installViaPkgMgr('zoxide') : this.installRelease());

    if (plan.desiredConfig.shellHook !== false) {
      await this.addHook(plan.desiredConfig.command);
    }
  }

  override async modify(pc: ParameterChange<ZoxideConfig>, plan: ModifyPlan<ZoxideConfig>): Promise<void> {
    const config = plan.desiredConfig;
    if (pc.name === 'shellHook' && pc.newValue === false) {
      await this.removeHook();
      return;
    }

    // A new command name replaces the init line
    if (config.shellHook !== false) {
      await this.removeHook();
      await this.addHook(config.command);
    }
  }

  override async destroy(_plan: DestroyPlan<ZoxideConfig>): Promise<void> {
    const $ = getPty();
    await this.removeHook();

    const { status, data } = await $.spawnSafe('command -v zoxide', { interactive: true });
    const binary = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
    const realPath = binary ? await fs.realpath(binary).catch(() => binary) : '';

    switch (installKind(realPath, Utils.isArchBased())) {
      case 'homebrew':
      case 'pacman': {
        await Utils.uninstallViaPkgMgr('zoxide');
        break;
      }

      case 'release': {
        await $.spawn(`rm -f ${RELEASE_BINARY}`, { requiresRoot: true });
        break;
      }

      default: {
        if (realPath) {
          Utils.log(`Leaving ${realPath}: zoxide was installed there by something other than Codify. Remove it the way you installed it.`);
        }
      }
    }

    const dataDir = dataDirectory();
    if (await FileUtils.dirExists(dataDir)) {
      Utils.log(`Keeping the folders zoxide learned in ${dataDir}, in case you install it again.`);
    }
  }

  /**
   * The newest release from GitHub, into /usr/local/bin. Ubuntu 22.04 packages zoxide 0.4, too old for --cmd, and
   * Red Hat based systems only have it in EPEL, so the distributions' packages aren't used.
   */
  private async installRelease(): Promise<void> {
    const $ = getPty();
    if ((await $.spawnSafe('which tar')).status !== SpawnStatus.SUCCESS) {
      await Utils.installViaPkgMgr('tar');
    }

    const latest = await fetch(`${RELEASES_URL}/latest`, { method: 'HEAD', redirect: 'follow' });
    const version = versionFromReleaseUrl(latest.url);
    if (!version) {
      throw new Error(`Unable to find the newest zoxide release (${RELEASES_URL}/latest answered ${latest.status} from ${latest.url})`);
    }

    const asset = linuxReleaseAsset(version);
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-zoxide-'));
    try {
      const archive = path.join(temporaryDir, asset);
      await downloadFile(`${RELEASES_URL}/download/v${version}/${asset}`, archive);
      await $.spawn(`tar -xzf ${shellArg(archive)} -C ${shellArg(temporaryDir)}`);

      // The binary is at the top of the archive, next to the man pages and completions
      const { data } = await $.spawn(`find ${shellArg(temporaryDir)} -type f -name zoxide -perm -u+x`);
      const binary = data.trim().split('\n').find((line) => line.trim().endsWith('/zoxide'))?.trim();
      if (!binary) {
        throw new Error(`The zoxide ${version} release (${asset}) has no zoxide binary in it`);
      }

      await $.spawn(`install -m 755 ${shellArg(binary)} ${RELEASE_BINARY}`, { requiresRoot: true });
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }

  private async addHook(command: string | undefined): Promise<void> {
    if (hasHook(await readShellRcFiles())) {
      return;
    }

    const shell = Utils.getShell();
    if (!isHookShell(shell)) {
      throw new Error(`Codify can add zoxide's init line to zsh and bash, but your shell is ${shell ?? 'unknown'}. See https://github.com/ajeetdsouza/zoxide#installation to add it by hand, and set shellHook to false.`);
    }

    await FileUtils.addToStartupFile(hookLine(shell, command ?? DEFAULT_COMMAND));
  }

  private async removeHook(): Promise<void> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasHook(await fs.readFile(file, 'utf8'))) {
        await FileUtils.removeLineFromFile(file, HOOK_REGEX);
      }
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
