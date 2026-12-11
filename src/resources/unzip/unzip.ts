import { ExampleConfig, Resource, ResourceSettings, SpawnStatus, Utils, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

const schema = z.object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/unzip/README.md' })
  .describe('Installs unzip on Linux with the system package manager. Resources that unpack .zip downloads require it, and Codify adds it to the plan when it\'s missing.');

export type UnzipConfig = z.infer<typeof schema>;

const exampleWithAwsCli: ExampleConfig = {
  title: 'unzip for a zip download',
  description: 'The AWS CLI installer for Linux comes as a .zip file, so unzip is set up first on a minimal Linux install.',
  configs: [
    { type: 'unzip', os: ['linux'] },
    { type: 'aws-cli', os: ['linux'], dependsOn: ['unzip'] },
  ],
};

export class UnzipResource extends Resource<UnzipConfig> {
  getSettings(): ResourceSettings<UnzipConfig> {
    return {
      id: 'unzip',
      operatingSystems: [OS.Linux],
      schema,
      import: {
        disabled: true,
      },
      // Other software on the system unpacks archives with it too: Codify leaves it installed
      destroy: {
        mode: 'never',
      },
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['zip', 'archive', 'extract', 'linux'],
        homepage: 'https://infozip.sourceforge.net/UnZip.html',
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleWithAwsCli,
        },
      },
    };
  }

  async refresh(): Promise<Partial<UnzipConfig> | null> {
    // `command -v` is part of sh: `which` itself is missing from some minimal images
    const { status } = await getPty().spawnSafe('sh -c "command -v unzip"');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(): Promise<void> {
    await Utils.installViaPkgMgr('unzip');
  }

  async destroy(): Promise<void> {}
}
