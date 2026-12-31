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

import { STARTER_HOOKS } from './pre-commit-utils.js';
import { RepositoriesParameter } from './repositories-parameter.js';

export const schema = z.object({
  repositories: z.array(z.string()).optional()
    .describe('Git repositories to install the hook in (pre-commit install), so the hooks of their .pre-commit-config.yaml run on every git commit, e.g. ["~/projects/my-app"].'),
  createConfig: z.boolean().optional()
    .describe('Write a starter .pre-commit-config.yaml into a repository that has none (a config that is already there is never changed). Without a config the hook refuses every commit. Defaults to true.'),
  starterHooks: z.array(z.enum(STARTER_HOOKS)).optional()
    .describe('The hooks of the starter config: "basic" (trailing whitespace, end of file, YAML and large file checks), "ruff" (Ruff\'s Python linter and formatter) and "gitleaks" (stops commits that contain passwords, keys or tokens). Defaults to ["basic"].'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/pre-commit/README.md' })
  .describe('Installs pre-commit, the framework that runs linters and formatters as Git hooks before each commit, and installs its hook in your repositories.');

export type PreCommitConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PreCommitConfig> = {
  repositories: [],
  createConfig: true,
  starterHooks: ['basic'],
}

const exampleBasic: ExampleConfig = {
  title: 'Hooks in your project',
  description: 'Install pre-commit and its Git hook in one of your repositories, with a starter config that also scans for secrets if it has none.',
  configs: [{
    type: 'pre-commit',
    repositories: ['~/projects/my-app'],
    starterHooks: ['basic', 'gitleaks'],
  }]
}

const exampleRuff: ExampleConfig = {
  title: 'Clone a Python project and lint it with Ruff',
  description: 'Clone your repository, then install the hook with a starter config that runs Ruff\'s linter and formatter on every commit.',
  configs: [
    { type: 'git-repository', repository: 'git@github.com:<Replace me here!>.git', directory: '~/projects/my-app' },
    { type: 'pre-commit', repositories: ['~/projects/my-app'], starterHooks: ['basic', 'ruff'] },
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
        starterHooks: { default: ['basic'], setting: true },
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
