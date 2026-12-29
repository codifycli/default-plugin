import {
  DestroyPlan,
  ExampleConfig,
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
import { shellArg } from '../../utils/shell-escape.js';
import {
  PROMPT_NAME_REGEX,
  RELEASE_BINARY,
  installKind,
  linuxReleaseAsset,
  versionFromReleaseUrl,
} from './chezmoi-utils.js';
import { ChezmoiRepositoryParameter } from './repository-parameter.js';

const RELEASES_URL = 'https://github.com/twpayne/chezmoi/releases';

export const schema = z.object({
  repository: z.string()
    .min(1)
    .optional()
    .describe('Your dotfiles repository, in any form chezmoi init takes: a GitHub user name ("octocat" means github.com/octocat/dotfiles), "octocat/my-dotfiles", "gitlab.com/octocat/dotfiles" or a full URL. chezmoi clones it into ~/.local/share/chezmoi.'),
  apply: z.boolean()
    .optional()
    .describe('Write the dotfiles into your home folder right after cloning (chezmoi init --apply). Defaults to true. With false, look at the changes with chezmoi diff and run chezmoi apply yourself.'),
  branch: z.string()
    .regex(/^[^\s'"`$\\;|&<>]+$/)
    .optional()
    .describe('The branch to clone instead of the default one, e.g. "macos".'),
  ssh: z.boolean()
    .optional()
    .describe('Clone over SSH (git@github.com:...) instead of HTTPS, for a private repository. Needs an SSH key your Git host knows, e.g. from the github-cli-ssh-key resource.'),
  promptValues: z.record(
    z.string().regex(PROMPT_NAME_REGEX).describe('The name of the prompt in your .chezmoi.toml.tmpl, e.g. "email".'),
    z.string().describe('The answer.'),
  )
    .optional()
    .describe('Answers to the questions your dotfiles ask the first time (promptStringOnce in .chezmoi.toml.tmpl), e.g. { "email": "ada@example.com" }. Questions you leave out are asked in the terminal.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/chezmoi/README.md' })
  .describe('Installs chezmoi, the dotfiles manager that keeps your shell, Git and editor config files in a Git repository, and sets up a new computer from your dotfiles repository with chezmoi init --apply.');

export type ChezmoiConfig = z.infer<typeof schema>;

const defaultConfig: Partial<ChezmoiConfig> = {
  repository: '<Replace me here!>',
  apply: true,
};

const exampleGithub: ExampleConfig = {
  title: 'Dotfiles from GitHub',
  description: 'Install chezmoi, clone github.com/octocat/dotfiles and write its files into your home folder, answering the email question the dotfiles ask.',
  configs: [{
    type: 'chezmoi',
    repository: 'octocat',
    promptValues: { email: 'octocat@example.com' },
  }],
};

const examplePrivate: ExampleConfig = {
  title: 'Private dotfiles over SSH',
  description: 'Create an SSH key, add it to GitHub, then clone a private dotfiles repository with chezmoi over SSH.',
  configs: [
    { type: 'ssh-key', keyType: 'ed25519', passphrase: '' },
    { type: 'github-cli' },
    { type: 'github-cli-auth', scopes: ['admin:public_key'] },
    { type: 'github-cli-ssh-key', title: 'Codify', keyFile: '~/.ssh/id_ed25519.pub' },
    { type: 'chezmoi', repository: 'octocat/private-dotfiles', ssh: true, dependsOn: ['github-cli-ssh-key'] },
  ],
};

export class ChezmoiResource extends Resource<ChezmoiConfig> {
  getSettings(): ResourceSettings<ChezmoiConfig> {
    return {
      id: 'chezmoi',
      // chezmoi clones with git
      requires: { macOS: ['homebrew', 'xcode-tools'], linux: ['git'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // A private repository is cloned over SSH, so the key has to be on GitHub first
      dependencies: ['ssh-key', 'ssh-add', 'ssh-config', 'github-cli-auth', 'github-cli-ssh-key', 'git'],
      parameterSettings: {
        repository: { stateful: new ChezmoiRepositoryParameter(), order: 1, primary: true },
        apply: { type: 'boolean', default: true, setting: true },
        branch: { type: 'string', setting: true },
        ssh: { type: 'boolean', setting: true },
        promptValues: { type: 'object', setting: true },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['dotfiles', 'zshrc', 'bashrc', 'gitconfig', 'config', 'sync', 'stow', 'yadm', 'new-machine'],
        homepage: 'https://www.chezmoi.io',
        defaultConfig,
        exampleConfigs: {
          example1: exampleGithub,
          example2: examplePrivate,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<ChezmoiConfig> | null> {
    const { status } = await getPty().spawnSafe('which chezmoi');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  override async create(): Promise<void> {
    await (Utils.isMacOS() || Utils.isArchBased() ? Utils.installViaPkgMgr('chezmoi') : this.installRelease());
  }

  override async destroy(_plan: DestroyPlan<ChezmoiConfig>): Promise<void> {
    const $ = getPty();
    const { status, data } = await $.spawnSafe('command -v chezmoi', { interactive: true });
    const binary = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
    const realPath = binary ? await fs.realpath(binary).catch(() => binary) : '';

    switch (installKind(realPath, Utils.isArchBased())) {
      case 'homebrew':
      case 'pacman': {
        await Utils.uninstallViaPkgMgr('chezmoi');
        break;
      }

      case 'release': {
        await $.spawn(`rm -f ${RELEASE_BINARY}`, { requiresRoot: true });
        break;
      }

      default: {
        if (realPath) {
          Utils.log(`Leaving ${realPath}: chezmoi was installed there by something other than Codify (its install script, go install). Remove it the way you installed it.`);
        }
      }
    }
  }

  /**
   * The newest release from GitHub, into /usr/local/bin. Debian, Ubuntu and Fedora don't all package chezmoi, and
   * the ones that do are often far behind.
   */
  private async installRelease(): Promise<void> {
    const $ = getPty();
    if ((await $.spawnSafe('which tar')).status !== SpawnStatus.SUCCESS) {
      await Utils.installViaPkgMgr('tar');
    }

    const latest = await fetch(`${RELEASES_URL}/latest`, { method: 'HEAD', redirect: 'follow' });
    const version = versionFromReleaseUrl(latest.url);
    if (!version) {
      throw new Error(`Unable to find the newest chezmoi release (${RELEASES_URL}/latest answered ${latest.status} from ${latest.url})`);
    }

    const asset = linuxReleaseAsset(version);
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-chezmoi-'));
    try {
      const archive = path.join(temporaryDir, asset);
      await downloadFile(`${RELEASES_URL}/download/v${version}/${asset}`, archive);
      await $.spawn(`tar -xzf ${shellArg(archive)} -C ${shellArg(temporaryDir)} chezmoi`);
      await $.spawn(`install -m 755 ${shellArg(path.join(temporaryDir, 'chezmoi'))} ${RELEASE_BINARY}`, { requiresRoot: true });
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }
}
