import { Resource, ResourceSettings, SpawnStatus, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { exampleDeployToVercel, exampleVercelCli } from './examples.js';

export const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/vercel/README.md' })
  .describe('Installs the Vercel CLI, which deploys websites and apps to Vercel from the terminal. Installed globally with npm, so it needs Node.js.');

export type VercelConfig = z.infer<typeof schema>;

export class VercelResource extends Resource<VercelConfig> {
  getSettings(): ResourceSettings<VercelConfig> {
    return {
      id: 'vercel',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // Node.js has to be installed first: the CLI is an npm package.
      dependencies: ['nvm', 'fnm', 'node', 'asdf-install', 'npm'],
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['hosting', 'deploy', 'nextjs', 'website'],
        homepage: 'https://vercel.com/docs/cli',
        alternatives: ['wrangler', 'netlify'],
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleVercelCli,
          example2: exampleDeployToVercel,
        },
      },
    };
  }

  async refresh(): Promise<Partial<VercelConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which vercel');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(): Promise<void> {
    const $ = getPty();
    const { status } = await $.spawnSafe('node --version', { interactive: true });
    if (status !== SpawnStatus.SUCCESS) {
      throw new Error('The Vercel CLI needs Node.js, which was not found. Add an "nvm" or "fnm" resource with the "lts" version.');
    }

    await $.spawn('npm install -g vercel', { interactive: true });
  }

  async destroy(): Promise<void> {
    const $ = getPty();
    await $.spawn('npm uninstall -g vercel', { interactive: true });
  }
}
