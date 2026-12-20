import {
  ExampleConfig,
  getPty,
  InstalledRuntime,
  isNumericVersion,
  ResourceSettings,
  RuntimeProvider,
  RuntimeReleases,
  RuntimeResource,
  SpawnStatus,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { loadNodeKeywordReleases } from '../node-release-versions.js';

export const schema = z.object({
  version: z
    .string()
    .describe('The Node.js version you need: a release ("22", "22.12.0"), a range (">=22.12", "^20") or "current", "lts", "latest". "current" (the default) is happy with any Node.js and installs the newest LTS release when there is none. "lts" and "latest" upgrade when a newer release is out.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/javascript/node/README.md' })
  .describe('Makes sure Node.js is installed. Uses the Node.js you already have when it fits, else installs it with the version manager you use (nvm, fnm or mise), or nvm when you have none.');

export type NodeConfig = z.infer<typeof schema>;

const defaultConfig: Partial<NodeConfig> = {
  version: 'lts',
}

const exampleRange: ExampleConfig = {
  title: 'Node.js 22.12 or newer',
  description: 'Use the Node.js you have when it is 22.12 or newer, else install the newest release in that range with your version manager.',
  configs: [{
    type: 'node',
    version: '>=22.12',
  }]
}

const exampleWithPnpm: ExampleConfig = {
  title: 'Node.js with pnpm',
  description: 'Make sure a Node.js LTS release is installed, then install pnpm on top of it.',
  configs: [
    { type: 'node', version: 'lts' },
    { type: 'pnpm' },
  ]
}

export class NodeResource extends RuntimeResource<NodeConfig> {
  getSettings(): ResourceSettings<NodeConfig> {
    return {
      id: 'node',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        version: { type: 'version', primary: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['nodejs', 'javascript', 'runtime', 'npm'],
        homepage: 'https://nodejs.org',
        alternatives: ['bun', 'deno'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleRange,
          example2: exampleWithPnpm,
        },
      },
    }
  }

  protected override displayName(): string {
    return 'Node.js';
  }

  runtimeProviders(): RuntimeProvider[] {
    return [
      { type: 'nvm', versions: 'nodeVersions', default: 'global' },
      { type: 'fnm', versions: 'nodeVersions', default: 'defaultVersion' },
      {
        type: 'mise-tool',
        versions: 'versions',
        parameters: { tool: 'node' },
        // mise takes releases and its own keywords, not ranges or "current"
        accepts: (version) => isNumericVersion(version) || version === 'lts' || version === 'latest',
        // Its versions replace the global versions of node in mise: only when the user declares it
        onlyWhenDeclared: true,
      },
    ];
  }

  defaultProvider(): string {
    return 'nvm';
  }

  // "latest" and "lts" are met by that release when it's already installed (by any version manager)
  protected override async releases(): Promise<RuntimeReleases> {
    return loadNodeKeywordReleases();
  }

  async probe(): Promise<InstalledRuntime | null> {
    const $ = getPty();
    const { data, status } = await $.spawnSafe('node --version');
    if (status === SpawnStatus.ERROR) {
      return null;
    }

    const version = data.trim().split(/\r?\n/).at(-1)?.trim().replace(/^v/, '');
    if (!version || !isNumericVersion(version)) {
      return null;
    }

    const { data: path, status: pathStatus } = await $.spawnSafe('command -v node');
    return {
      version,
      path: pathStatus === SpawnStatus.SUCCESS ? path.trim().split(/\r?\n/).at(-1)?.trim() : undefined,
    };
  }
}
