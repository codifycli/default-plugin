import { ExampleConfig, PackageManager, Resource, ResourceSettings, SpawnStatus, Utils, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';

import { GitEmailParameter } from './git-email-paramater.js';
import { GitNameParameter } from './git-name-parameter.js';
import { GitSigningKeyParameter } from './git-signing-key-parameter.js';
import { GIT_WINGET_ID, whichGitCommand } from './git-windows.js';

export const schema = z.object({
  email: z.string().optional().describe('The email address for your commits (git config --global user.email).'),
  username: z.string().optional().describe('The name for your commits (git config --global user.name).'),
  signingKey: z.string().optional().describe(
    'SSH public key to sign every commit and tag with (ex: ~/.ssh/id_ed25519.pub). Sets gpg.format to ssh, '
    + 'user.signingkey, commit.gpgsign and tag.gpgsign. Upload the same key to GitHub as a signing key '
    + '(github-cli-ssh-key with keyType "signing") for commits to show as Verified. Needs git 2.34 or newer.',
  ),
})
  .describe('Installs git if it\'s missing (Git for Windows on Windows) and sets the name and email your commits are signed with (git config --global user.name and user.email).');

export type GitConfig = z.infer<typeof schema>;

const exampleSigning: ExampleConfig = {
  title: 'Signed commits that GitHub shows as Verified',
  description: 'Create an SSH key, sign every commit and tag with it and upload it to GitHub as a signing key.',
  configs: [
    { type: 'ssh-key', keyType: 'ed25519', passphrase: '' },
    {
      type: 'git',
      email: 'you@example.com',
      username: 'Your Name',
      signingKey: '~/.ssh/id_ed25519.pub',
      dependsOn: ['ssh-key'],
    },
    { type: 'github-cli' },
    { type: 'github-cli-auth', scopes: ['admin:ssh_signing_key'] },
    {
      type: 'github-cli-ssh-key',
      title: 'My laptop (signing)',
      keyFile: '~/.ssh/id_ed25519.pub',
      keyType: 'signing',
    },
  ],
}

const exampleConfig: ExampleConfig = {
  title: 'Configure global git identity',
  description: 'Set the global git username and email used for all commits on this machine.',
  configs: [{
    type: 'git',
    email: 'you@example.com',
    username: 'Your Name',
  }]
}

export class GitResource extends Resource<GitConfig> {
  getSettings(): ResourceSettings<GitConfig> {
    return {
      id: 'git',
      requires: { macOS: ['xcode-tools'] },
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        email: { stateful: new GitEmailParameter(), primary: true, },
        username: { stateful: new GitNameParameter(), primary: true },
        signingKey: { stateful: new GitSigningKeyParameter() },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.GIT_GITHUB,
        keywords: ['version-control', 'gitconfig'],
        homepage: 'https://git-scm.com',
        exampleConfigs: {
          example1: exampleConfig,
          example2: exampleSigning,
        },
      },
    }
  }

  async refresh(): Promise<Partial<GitConfig> | null> {
    return await isGitInstalled() ? {} : null;
  }

  async create(): Promise<void> {
    // On macOS git comes with the Xcode Command Line Tools (required, so applied first)
    if (await isGitInstalled({ interactive: true })) {
      return;
    }

    // Windows: Git for Windows, from winget
    await Utils.installViaPkgMgr('git', { [PackageManager.WINGET]: { packageName: GIT_WINGET_ID } });
  }

  async destroy(): Promise<void> {
    if (Utils.isMacOS() && await gitPath({ interactive: true }) === MACOS_SYSTEM_GIT) {
      console.warn('git is part of the Xcode Command Line Tools on macOS and cannot be uninstalled separately. Skipping...');
      return;
    }

    await Utils.uninstallViaPkgMgr('git', { [PackageManager.WINGET]: { packageName: GIT_WINGET_ID } });
  }
}

const MACOS_SYSTEM_GIT = '/usr/bin/git';

async function gitPath(options?: { interactive?: boolean }): Promise<null | string> {
  const { data, status } = await getPty().spawnSafe(whichGitCommand(), options);
  return status === SpawnStatus.ERROR || !data.trim() ? null : data.trim();
}

/**
 * On a fresh Mac /usr/bin/git is a stub that opens an "install developer tools" dialog, so `which git` alone is not
 * enough: the system git only works once the Xcode Command Line Tools (or Xcode) are installed.
 */
async function isGitInstalled(options?: { interactive?: boolean }): Promise<boolean> {
  const path = await gitPath(options);
  if (!path) {
    return false;
  }

  if (Utils.isMacOS() && path === MACOS_SYSTEM_GIT) {
    const { status } = await getPty().spawnSafe('xcode-select -p', options);
    return status === SpawnStatus.SUCCESS;
  }

  return true;
}
