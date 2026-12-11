import { Resource, ResourceSettings, SpawnStatus, getPty, Utils, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';
import { requiresOnMacOS } from '../../../utils/requires.js';

export const schema = z.object({})
  .describe('Installs pgcli, a command line client for PostgreSQL with auto-completion and syntax highlighting.');


export type PgcliConfig = z.infer<typeof schema>;

export class PgcliResource extends Resource<PgcliConfig> {
  getSettings(): ResourceSettings<PgcliConfig> {
    return {
      id: 'pgcli',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: [...Utils.isMacOS() ? ['homebrew'] : []],
      registry: {
        category: ResourceCategory.DATABASES,
        keywords: ['postgres', 'postgresql', 'sql'],
        homepage: 'https://www.pgcli.com',
      },
    }
  }

  override async refresh(): Promise<Partial<PgcliConfig> | null> {
    const $ = getPty();

    const result = await $.spawnSafe('which pgcli');
    if (result.status === SpawnStatus.ERROR) {
      return null;
    }

    return {}
  }

  override async create(): Promise<void> {
    await Utils.installViaPkgMgr('pgcli');
  }

  override async destroy(): Promise<void> {
    await Utils.uninstallViaPkgMgr('pgcli');
  }

}
