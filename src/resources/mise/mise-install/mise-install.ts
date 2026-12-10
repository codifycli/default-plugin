import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  getPty,
  Resource,
  ResourceSettings,
  SpawnStatus,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import path from 'node:path';

import { requiresOnMacOS } from '../../../utils/requires.js';
import { MISE_ENV } from '../mise-cli.js';
import { hasMissingProjectTools, isTrusted, PROJECT_CONFIG_FILES } from '../mise-utils.js';

const schema = z.object({
  directory: z
    .string()
    .describe('The project directory with a mise.toml, .mise.toml or .tool-versions file (e.g. "~/projects/web-app").'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/mise/mise-install/README.md' })
  .describe('Installs the tool versions a project pins in its mise.toml or .tool-versions file with mise install, and trusts the project\'s mise config.');

export type MiseInstallConfig = z.infer<typeof schema>;

const defaultConfig: Partial<MiseInstallConfig> = {
  directory: '<Replace me here!>',
}

const exampleProject: ExampleConfig = {
  title: 'Install a project\'s tools with mise',
  description: 'Install every tool version a project pins in its mise.toml, for example after cloning it on a new machine.',
  configs: [{
    type: 'mise-install',
    directory: '~/projects/web-app',
  }]
}

const exampleCloneAndInstall: ExampleConfig = {
  title: 'Clone a repository and set it up with mise',
  description: 'Install mise, clone a repository, install the tools it pins and then its dependencies.',
  configs: [
    { type: 'mise' },
    { type: 'git-repository', repository: 'git@github.com:org/web-app.git', directory: '~/projects/web-app' },
    { type: 'mise-install', directory: '~/projects/web-app' },
    { type: 'project-install', directory: '~/projects/web-app' },
  ]
}

export class MiseInstallResource extends Resource<MiseInstallConfig> {
  getSettings(): ResourceSettings<MiseInstallConfig> {
    return {
      id: 'mise-install',
      operatingSystems: [OS.Darwin, OS.Linux],
      // Some tools build from source (ruby, python on some systems)
      requires: ['mise', ...requiresOnMacOS('xcode-tools')],
      dependencies: ['mise', 'mise-tool', 'git-repository', 'git-repositories'],
      schema,
      parameterSettings: {
        directory: { type: 'directory' },
      },
      allowMultiple: {
        identifyingParameters: ['directory'],
      },
      import: {
        disabled: true,
      },
      // The project's tools can be shared with other projects and the global config: Codify leaves them installed
      destroy: {
        mode: 'never',
      },
      registry: {
        category: ResourceCategory.PROJECTS_SCRIPTS,
        keywords: ['mise-en-place', 'tool-versions', 'mise-toml', 'version-manager', 'project-setup'],
        homepage: 'https://mise.jdx.dev/configuration.html',
        defaultConfig,
        exampleConfigs: {
          example1: exampleProject,
          example2: exampleCloneAndInstall,
        },
      },
    }
  }

  override async validate(parameters: Partial<MiseInstallConfig>): Promise<void> {
    // The directory can come from a git-repository applied in the same run, so only a file in its place is an error
    if (parameters.directory) {
      await FileUtils.checkDirExistsOrThrowIfFile(parameters.directory);
    }
  }

  override async refresh(parameters: Partial<MiseInstallConfig>): Promise<Partial<MiseInstallConfig> | null> {
    const $ = getPty();
    const { directory } = parameters;

    if (!directory || !(await FileUtils.dirExists(directory))) {
      return null;
    }

    // No config (yet): create says so
    if (!(await hasProjectConfig(directory)) || (await $.spawnSafe('which mise')).status === SpawnStatus.ERROR) {
      return null;
    }

    const { data } = await $.spawnSafe('mise trust --show', { cwd: directory });
    if (!isTrusted(data)) {
      return null;
    }

    // The pty merges stderr into the output, and mise warns about the missing tools there ("mise WARN  missing:
    // jq@1.8.0") before the JSON. Keep only stdout so the JSON parses.
    const missing = await $.spawnSafe('mise ls --missing --json 2>/dev/null', { cwd: directory });
    if (missing.status === SpawnStatus.ERROR || hasMissingProjectTools(missing.data, directory)) {
      return null;
    }

    return parameters;
  }

  override async create(plan: CreatePlan<MiseInstallConfig>): Promise<void> {
    const $ = getPty();
    const { directory } = plan.desiredConfig;

    if (!(await hasProjectConfig(directory))) {
      throw new Error(`${directory} has no mise config. Add a mise.toml or .tool-versions file to it (${PROJECT_CONFIG_FILES.join(', ')}).`);
    }

    // `mise install` trusts the project on its own in recent mise; older versions need it first
    await $.spawn('mise trust', { cwd: directory, env: MISE_ENV, interactive: true });

    await $.spawn('mise install', { cwd: directory, env: MISE_ENV, interactive: true });
  }

  override async destroy(_plan: DestroyPlan<MiseInstallConfig>): Promise<void> {}
}

async function hasProjectConfig(directory: string): Promise<boolean> {
  for (const file of PROJECT_CONFIG_FILES) {
    if (await FileUtils.fileExists(path.join(directory, file))) {
      return true;
    }
  }

  return false;
}
