import { Resource, ResourceSettings, SpawnStatus, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { exampleDeployToVercel, exampleVercelTeam } from '../examples.js';

export const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/vercel/vercel-auth/README.md' })
  .describe('Logs the Vercel CLI in to your Vercel account through the browser. People without an account can sign up for a free one on the same page.');

export type VercelAuthConfig = z.infer<typeof schema>;

export class VercelAuthResource extends Resource<VercelAuthConfig> {
  getSettings(): ResourceSettings<VercelAuthConfig> {
    return {
      id: 'vercel-auth',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['vercel'],
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['vercel', 'login'],
        homepage: 'https://vercel.com/docs/cli/login',
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleDeployToVercel,
          example2: exampleVercelTeam,
        },
      },
    };
  }

  // vercel whoami exits with 1 when nobody is logged in. A VERCEL_TOKEN environment variable counts as logged in.
  async refresh(): Promise<Partial<VercelAuthConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('vercel whoami');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(): Promise<void> {
    const $ = getPty();
    await $.spawn('vercel login', { interactive: true, stdin: true });
  }

  async destroy(): Promise<void> {
    const $ = getPty();
    await $.spawn('vercel logout', { interactive: true });
  }
}
