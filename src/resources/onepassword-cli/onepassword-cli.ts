import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  PackageManager,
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

import { aptSourceExists, debArchitecture, removeRootFiles, writeRootFile } from '../browsers/linux-install.js';
import { downloadFile } from '../../utils/download.js';
import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import {
  APT_KEY_PATH,
  APT_REPO_HOST,
  APT_SOURCES_PATH,
  BREW_CASK,
  CODIFY_MARKER,
  COMPLETION_REGEX,
  KEY_URL,
  LINUX_PACKAGE,
  RPM_REPO_PATH,
  aptSources,
  completionLine,
  hasCompletion,
  isCompletionShell,
  opInstallKind,
  rpmRepoFile,
} from './onepassword-utils.js';

export const schema = z.object({
  shellCompletion: z.boolean().optional()
    .describe('Add tab completion for op to your shell startup file (.zshrc or .bashrc), so op item get <Tab> completes commands and flags. Defaults to true.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/onepassword-cli/README.md' })
  .describe('Installs the 1Password CLI (op) from Homebrew or 1Password\'s apt and dnf repositories, and adds its tab completion. op reads passwords, API keys and SSH keys from your 1Password vaults into scripts, .env files and commands.');

export type OnePasswordCliConfig = z.infer<typeof schema>;

const defaultConfig: Partial<OnePasswordCliConfig> = {
  shellCompletion: true,
};

const exampleCli: ExampleConfig = {
  title: '1Password CLI with tab completion',
  description: 'Install op and its tab completion, so scripts can read secrets with op read and op run instead of keeping them in plain text files.',
  configs: [{
    type: 'onepassword-cli',
    shellCompletion: true,
  }],
};

const exampleSecrets: ExampleConfig = {
  title: 'Load project secrets from 1Password',
  description: 'Install op and direnv, so a project\'s .envrc can fill its environment from your vault (export API_KEY=$(op read "op://Dev/Stripe/key")) whenever you enter the folder.',
  configs: [
    { type: 'onepassword-cli', shellCompletion: true },
    { type: 'direnv' },
  ],
};

export class OnePasswordCliResource extends Resource<OnePasswordCliConfig> {
  getSettings(): ResourceSettings<OnePasswordCliConfig> {
    return {
      id: 'onepassword-cli',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        shellCompletion: { type: 'boolean', canModify: true, default: true },
      },
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['1password', 'op', 'password-manager', 'secrets', 'vault', 'credentials', 'api-keys', 'env'],
        homepage: 'https://developer.1password.com/docs/cli/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleCli,
          example2: exampleSecrets,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<OnePasswordCliConfig> | null> {
    const { status } = await getPty().spawnSafe('which op');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    return { shellCompletion: await this.hasCompletion() };
  }

  override async create(plan: CreatePlan<OnePasswordCliConfig>): Promise<void> {
    await this.install();

    if (plan.desiredConfig.shellCompletion !== false) {
      await this.addCompletion();
    }
  }

  override async modify(pc: ParameterChange<OnePasswordCliConfig>, _plan: ModifyPlan<OnePasswordCliConfig>): Promise<void> {
    if (pc.name === 'shellCompletion') {
      await (pc.newValue === false ? this.removeCompletion() : this.addCompletion());
    }
  }

  override async destroy(_plan: DestroyPlan<OnePasswordCliConfig>): Promise<void> {
    await this.removeCompletion();

    const $ = getPty();
    const caskInstalled = Utils.isMacOS()
      && (await $.spawnSafe(`brew list --cask ${BREW_CASK}`, { interactive: true })).status === SpawnStatus.SUCCESS;
    const { data, status } = await $.spawnSafe('command -v op', { interactive: true });
    const found = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
    const realPath = found.startsWith('/') ? await fs.realpath(found).catch(() => found) : '';

    switch (opInstallKind(realPath, caskInstalled)) {
      case 'homebrew-cask': {
        await Utils.uninstallViaPkgMgr(BREW_CASK, { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
        break;
      }

      case 'package-manager': {
        await Utils.uninstallViaPkgMgr(LINUX_PACKAGE);
        await this.removeRepository();
        break;
      }

      default: {
        if (realPath) {
          Utils.log(`Leaving op at ${realPath}: it wasn't installed by Homebrew, apt or dnf. Remove it the way you installed it.`);
        }
      }
    }

    Utils.log('Keeping ~/.config/op, which holds the accounts op knows about. Run op signout --all first to sign out everywhere.');
  }

  private async install(): Promise<void> {
    if (Utils.isMacOS()) {
      // The cask runs 1Password's signed installer package, which puts op in /usr/local/bin
      await Utils.installViaPkgMgr(BREW_CASK, { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
      return;
    }

    if (Utils.isDebianBased()) {
      await this.addAptRepository();
    } else if (Utils.isRedhatBased()) {
      await this.addRpmRepository();
    } else if (Utils.isArchBased()) {
      throw new Error('Arch Linux only has the 1Password CLI in the AUR. Add "1password-cli" to the aur resource (https://codifycli.com/resources/aur) to install it.');
    } else {
      throw new Error('Codify installs the 1Password CLI with Homebrew, apt or dnf, and this system has none of them. See https://developer.1password.com/docs/cli/get-started/ for other ways.');
    }

    // The package manager refreshes its package lists first, so the new repository is found
    await Utils.installViaPkgMgr(LINUX_PACKAGE);
  }

  private async addAptRepository(): Promise<void> {
    if (await aptSourceExists(APT_REPO_HOST)) {
      Utils.log('Using the 1Password apt repository that is already set up in /etc/apt/sources.list.d.');
      return;
    }

    Utils.log(`Adding 1Password's apt repository (${APT_SOURCES_PATH}) and its signing key (${APT_KEY_PATH}).`);
    await downloadFile(KEY_URL, APT_KEY_PATH, { requiresRoot: true });
    await writeRootFile(APT_SOURCES_PATH, aptSources(await debArchitecture()));
  }

  private async addRpmRepository(): Promise<void> {
    const { status } = await getPty().spawnSafe('grep -rqsF "downloads.1password.com/linux/rpm" /etc/yum.repos.d');
    if (status === SpawnStatus.SUCCESS) {
      Utils.log('Using the 1Password repository that is already set up in /etc/yum.repos.d.');
      return;
    }

    Utils.log(`Adding 1Password's repository (${RPM_REPO_PATH}) and importing its signing key.`);
    await getPty().spawn(`rpm --import ${shellArg(KEY_URL)}`, { requiresRoot: true });
    await writeRootFile(RPM_REPO_PATH, rpmRepoFile());
  }

  /** Removes the repository files Codify wrote. Files 1Password's own guide wrote (without the marker) stay. */
  private async removeRepository(): Promise<void> {
    const ours: string[] = [];
    for (const file of [APT_SOURCES_PATH, RPM_REPO_PATH]) {
      const contents = await fs.readFile(file, 'utf8').catch(() => '');
      if (contents.startsWith(CODIFY_MARKER)) {
        ours.push(file);
      }
    }

    // The key has its own name and only signs Codify's apt source
    if (ours.includes(APT_SOURCES_PATH)) {
      ours.push(APT_KEY_PATH);
    }

    await removeRootFiles(ours);
  }

  private async hasCompletion(): Promise<boolean> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasCompletion(await fs.readFile(file, 'utf8'))) {
        return true;
      }
    }

    return false;
  }

  private async addCompletion(): Promise<void> {
    if (await this.hasCompletion()) {
      return;
    }

    const shell = Utils.getShell();
    if (!isCompletionShell(shell)) {
      Utils.log(`Skipping op's tab completion: Codify adds it to zsh and bash, and your shell is ${shell ?? 'unknown'}. op completion --help shows how to add it to yours.`);
      return;
    }

    await FileUtils.addToStartupFile(completionLine(shell));
  }

  private async removeCompletion(): Promise<void> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasCompletion(await fs.readFile(file, 'utf8'))) {
        await FileUtils.removeLineFromFile(file, COMPLETION_REGEX);
      }
    }
  }
}
