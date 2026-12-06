import { ExampleConfig, getPty, Resource, ResourceSettings, SpawnStatus, Utils, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';
import * as os from 'node:os';
import { requiresOnMacOS } from '../../../utils/requires.js';

export const schema = z.object({})
  .describe('Installs Git LFS (Large File Storage), which keeps large files like images and datasets out of the git history, and runs git lfs install to turn it on.');


export type GitLfsConfig = z.infer<typeof schema>;

const exampleWithRepo: ExampleConfig = {
  title: 'Install Git LFS and clone a repository',
  description: 'Install Git LFS and clone a repository that uses LFS for large file storage.',
  configs: [
    {
      type: 'git-lfs',
    },
    {
      type: 'git-repository',
      repository: 'git@github.com:org/repo-with-lfs.git',
      directory: '~/projects/repo-with-lfs',
      dependsOn: ['git-lfs'],
    },
  ]
}

export class GitLfsResource extends Resource<GitLfsConfig> {
  getSettings(): ResourceSettings<GitLfsConfig> {
    return {
      id: 'git-lfs',
      requires: requiresOnMacOS('homebrew', 'xcode-tools'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['homebrew'],
      registry: {
        category: ResourceCategory.GIT_GITHUB,
        keywords: ['large-files', 'version-control'],
        homepage: 'https://git-lfs.com',
        exampleConfigs: {
          example1: exampleWithRepo,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<GitLfsConfig> | null> {
    const $ = getPty();

    const result = await $.spawnSafe('git lfs');

    if (result.status === SpawnStatus.ERROR) {
      return null;
    }

    if (!await this.checkIfGitLfsIsInstalled()) {
      return null;
    }

    return {}
  }

  // FYI: This create might be called if git-lfs is installed but not initialized.
  override async create(): Promise<void> {
    const $ = getPty();
    await Utils.installViaPkgMgr('git-lfs');

    await $.spawn('git lfs install', { cwd: os.homedir(), interactive: true });
  }

  override async destroy(): Promise<void> {
    const $ = getPty();
    await $.spawn('git lfs uninstall', { cwd: os.homedir(), interactive: true });

    await Utils.uninstallViaPkgMgr('git-lfs');
  }

  private async checkIfGitLfsIsInstalled(): Promise<boolean> {
    const $ = getPty();

    const gitLfsStatus = await $.spawn('git lfs env', { cwd: os.homedir(), interactive: true, disableWrapping: true });
    const lines = gitLfsStatus.data.split('\n');

    // When git lfs exists but git lfs install hasn't been called (or has been undone by
    // `git lfs uninstall`, which removes the whole [filter "lfs"] section), `git lfs env` prints
    // either empty values (`git config filter.lfs.process = ""`) or no filter.lfs lines at all —
    // both mean "not initialized", not just the empty-string case.
    const filterLfsLines = lines.filter((l) => l.includes('git config filter.lfs'));
    const hasConfiguredFilter = filterLfsLines.length > 0
      && filterLfsLines.every((l) => l.split('=')[1].trim() !== '""');

    return hasConfiguredFilter;
  }
}
