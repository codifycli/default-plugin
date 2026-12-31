import {
  CreatePlan,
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

import { RepositoriesParameter } from './repositories-parameter.js';

export const schema = z.object({
  repositories: z.array(z.string()).optional()
    .describe('Git repositories to install the hook in (pre-commit install), so the hooks of their .pre-commit-config.yaml run on every git commit, e.g. ["~/projects/my-app"].'),
  createConfig: z.boolean().optional()
    .describe('Write a starter .pre-commit-config.yaml (trailing whitespace, end of file, YAML and large file checks) into a repository that has none. Without a config the hook refuses every commit. Defaults to true.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/pre-commit/README.md' })
  .describe('Installs pre-commit, the framework that runs linters and formatters as Git hooks before each commit, and installs its hook in your repositories.');

export type PreCommitConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PreCommitConfig> = {
  repositories: [],
  createConfig: true,
}

const exampleBasic: ExampleConfig = {
  title: 'Hooks in your project',
  description: 'Install pre-commit and its Git hook in one of your repositories, with a starter config if it has none.',
  configs: [{
    type: 'pre-commit',
    repositories: ['~/projects/my-app'],
  }]
}

const exampleRuff: ExampleConfig = {
  title: 'Lint Python with Ruff before each commit',
  description: 'Write a .pre-commit-config.yaml that runs Ruff\'s linter and formatter, then install the hook that runs it on every commit.',
  configs: [
    {
      type: 'file',
      path: '~/projects/my-app/.pre-commit-config.yaml',
      contents: 'repos:\n  - repo: https://github.com/astral-sh/ruff-pre-commit\n    rev: v0.14.10\n    hooks:\n      - id: ruff-check\n        args: [--fix]\n      - id: ruff-format\n',
      onlyCreate: true,
    },
    { type: 'pre-commit', repositories: ['~/projects/my-app'], dependsOn: ['file'] },
  ]
}

export class PreCommitResource extends Resource<PreCommitConfig> {
  getSettings(): ResourceSettings<PreCommitConfig> {
    return {
      id: 'pre-commit',
      requires: { macOS: ['homebrew'], linux: ['git'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['git-repository', 'git-repositories', 'file'],
      parameterSettings: {
        repositories: { stateful: new RepositoriesParameter(), primary: true, destroyItems: true },
        createConfig: { type: 'boolean', default: true, setting: true },
      },
      destroy: { removeStatefulParametersFirst: true },
      registry: {
        category: ResourceCategory.GIT_GITHUB,
        keywords: ['git-hooks', 'hooks', 'lint', 'linter', 'formatter', 'ruff', 'pre-commit-config'],
        homepage: 'https://pre-commit.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleRuff,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<PreCommitConfig> | null> {
    const { status } = await getPty().spawnSafe('which pre-commit');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    return {};
  }

  override async create(_plan: CreatePlan<PreCommitConfig>): Promise<void> {
    await Utils.installViaPkgMgr('pre-commit');
  }

  override async destroy(_plan: DestroyPlan<PreCommitConfig>): Promise<void> {
    await Utils.uninstallViaPkgMgr('pre-commit');
    Utils.log('Keeping pre-commit\'s cache of hook environments in ~/.cache/pre-commit. Run pre-commit clean first, or delete the folder, to free the space.');
  }
}
