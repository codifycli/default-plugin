import { Resource, ResourceSettings, SpawnStatus, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { exampleDeployToNetlify, exampleNetlifyCli } from './examples.js';

export const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/netlify/README.md' })
  .describe('Installs the Netlify CLI, which builds and deploys websites to Netlify from the terminal. Installed globally with npm, so it needs Node.js.');

export type NetlifyConfig = z.infer<typeof schema>;

export class NetlifyResource extends Resource<NetlifyConfig> {
  getSettings(): ResourceSettings<NetlifyConfig> {
    return {
      id: 'netlify',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // Node.js has to be installed first: the CLI is an npm package.
      dependencies: ['nvm', 'fnm', 'asdf-install', 'npm'],
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['netlify-cli', 'hosting', 'deploy', 'website', 'jamstack'],
        homepage: 'https://docs.netlify.com/cli/get-started/',
        alternatives: ['wrangler', 'vercel'],
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleNetlifyCli,
          example2: exampleDeployToNetlify,
        },
      },
    };
  }

  async refresh(): Promise<Partial<NetlifyConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which netlify');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(): Promise<void> {
    const $ = getPty();
    const { status } = await $.spawnSafe('node --version', { interactive: true });
    if (status !== SpawnStatus.SUCCESS) {
      throw new Error('The Netlify CLI needs Node.js, which was not found. Add an "nvm" or "fnm" resource with the "lts" version.');
    }

    await $.spawn('npm install -g netlify-cli', { interactive: true });
  }

  async destroy(): Promise<void> {
    const $ = getPty();
    await $.spawn('npm uninstall -g netlify-cli', { interactive: true });
  }
}
