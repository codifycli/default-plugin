import { ExampleConfig, Resource, ResourceSettings, SpawnStatus, Utils, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

const schema = z.object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/curl/README.md' })
  .describe('Installs curl on Linux with the system package manager. Resources that run an install script require it, and Codify adds it to the plan when it\'s missing.');

export type CurlConfig = z.infer<typeof schema>;

const exampleWithNvm: ExampleConfig = {
  title: 'curl for an install script',
  description: 'nvm installs itself with a script that downloads with curl, so curl is set up first on a minimal Linux install.',
  configs: [
    { type: 'curl', os: ['linux'] },
    { type: 'nvm', global: 'lts', nodeVersions: ['lts'], os: ['linux'], dependsOn: ['curl'] },
  ],
};

export class CurlResource extends Resource<CurlConfig> {
  getSettings(): ResourceSettings<CurlConfig> {
    return {
      id: 'curl',
      operatingSystems: [OS.Linux],
      schema,
      import: {
        disabled: true,
      },
      // Much of the system (package managers, update tools, scripts) uses curl: Codify leaves it installed
      destroy: {
        mode: 'never',
      },
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['download', 'http', 'install-script', 'linux'],
        homepage: 'https://curl.se',
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleWithNvm,
        },
      },
    };
  }

  async refresh(): Promise<Partial<CurlConfig> | null> {
    // `command -v` is part of sh: `which` itself is missing from some minimal images
    const { status } = await getPty().spawnSafe('sh -c "command -v curl"');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(): Promise<void> {
    await Utils.installViaPkgMgr('curl');
  }

  async destroy(): Promise<void> {}
}
