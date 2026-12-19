import { Resource, ResourceSettings, SpawnStatus, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { exampleDeployToNetlify, exampleNetlifyTeam } from '../examples.js';

export const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/netlify/netlify-auth/README.md' })
  .describe('Logs the Netlify CLI in to your Netlify account through the browser. People without an account can sign up for a free one on the same page.');

export type NetlifyAuthConfig = z.infer<typeof schema>;

export class NetlifyAuthResource extends Resource<NetlifyAuthConfig> {
  getSettings(): ResourceSettings<NetlifyAuthConfig> {
    return {
      id: 'netlify-auth',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['netlify'],
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['netlify', 'login'],
        homepage: 'https://docs.netlify.com/cli/get-started/#authentication',
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleDeployToNetlify,
          example2: exampleNetlifyTeam,
        },
      },
    };
  }

  // Asking the API for the current user fails when nobody is logged in. NETLIFY_AUTH_TOKEN counts as logged in.
  async refresh(): Promise<Partial<NetlifyAuthConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('netlify api getCurrentUser');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(): Promise<void> {
    const $ = getPty();
    await $.spawn('netlify login', { interactive: true, stdin: true });
  }

  async destroy(): Promise<void> {
    const $ = getPty();
    await $.spawn('netlify logout', { interactive: true });
  }
}
