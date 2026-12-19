import {
  CreatePlan,
  DestroyPlan,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { shellArg } from '../../../utils/shell-escape.js';
import { exampleGithubCliAliasBasic, exampleGithubCliAliasShell } from '../examples.js';

export const schema = z
  .object({
    alias: z
      .string()
      .describe('Name of the alias (e.g. co, used as gh co).'),
    expansion: z
      .string()
      .describe('Command the alias runs (e.g. pr checkout).'),
    shell: z
      .boolean()
      .optional()
      .describe('Run the expansion through sh, so it can use pipes, redirects and other shell features.'),
  })
  .meta({ $comment: 'https://cli.github.com/manual/gh_alias_set' })
  .describe('Creates a GitHub CLI alias, a short name for a longer gh command (gh alias set).');

export type GithubCliAliasConfig = z.infer<typeof schema>;

const defaultConfig: Partial<GithubCliAliasConfig> = {
  shell: false,
};

export class GithubCliAliasResource extends Resource<GithubCliAliasConfig> {
  getSettings(): ResourceSettings<GithubCliAliasConfig> {
    return {
      id: 'github-cli-alias',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['github-cli'],
      parameterSettings: {
        alias: {},
        expansion: { canModify: true },
        shell: { canModify: true },
      },
      allowMultiple: {
        identifyingParameters: ['alias'],
        findAllParameters: async () => {
          const $ = getPty();
          const { data, status } = await $.spawnSafe('gh alias list');
          if (status === SpawnStatus.ERROR || !data.trim()) return [];

          return data
            .split('\n')
            .filter(Boolean)
            .map((line) => {
              // gh alias list outputs "alias: expansion" (colon-space separated)
              const colonIdx = line.indexOf(':');
              const alias = (colonIdx !== -1 ? line.slice(0, colonIdx) : line).trim();
              return { alias };
            })
            .filter((a) => Boolean(a.alias));
        },
      },
      registry: {
        category: ResourceCategory.GIT_GITHUB,
        keywords: ['gh', 'github', 'shortcuts'],
        homepage: 'https://cli.github.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleGithubCliAliasBasic,
          example2: exampleGithubCliAliasShell,
        },
      },
    };
  }

  async refresh(params: Partial<GithubCliAliasConfig>): Promise<Partial<GithubCliAliasConfig> | null> {
    const $ = getPty();

    const { data, status } = await $.spawnSafe('gh alias list');
    if (status === SpawnStatus.ERROR || !data.trim()) return null;

    const found = this.parseAliasList(data).find((a) => a.alias === params.alias);
    if (!found) return null;

    return {
      alias: found.alias,
      expansion: found.expansion,
      shell: found.shell,
    };
  }

  async create(plan: CreatePlan<GithubCliAliasConfig>): Promise<void> {
    const $ = getPty();
    const { alias, expansion, shell } = plan.desiredConfig;
    const shellFlag = shell ? ' --shell' : '';
    await $.spawn(`gh alias set ${shellArg(alias)} ${shellArg(expansion)}${shellFlag}`, { interactive: true });
  }

  async modify(pc: ParameterChange<GithubCliAliasConfig>, plan: ModifyPlan<GithubCliAliasConfig>): Promise<void> {
    if (pc.name === 'expansion' || pc.name === 'shell') {
      const $ = getPty();
      const { alias, expansion, shell } = plan.desiredConfig;
      const shellFlag = shell ? ' --shell' : '';
      await $.spawn(
        `gh alias set --clobber ${shellArg(alias)} ${shellArg(expansion)}${shellFlag}`,
        { interactive: true },
      );
    }
  }

  async destroy(plan: DestroyPlan<GithubCliAliasConfig>): Promise<void> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which gh', { interactive: true });
    if (status === SpawnStatus.ERROR) return;
    await $.spawn(`gh alias delete ${shellArg(plan.currentConfig.alias)}`, { interactive: true });
  }

  private parseAliasList(output: string): Array<{ alias: string; expansion: string; shell: boolean }> {
    return output
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        // gh alias list outputs "alias: expansion" (colon-space separated)
        const colonIdx = line.indexOf(':');
        if (colonIdx === -1) return null;

        const alias = line.slice(0, colonIdx).trim();
        const rawExpansion = line.slice(colonIdx + 1).trim();
        const isShell = rawExpansion.startsWith('!');

        return {
          alias,
          expansion: isShell ? rawExpansion.slice(1) : rawExpansion,
          shell: isShell,
        };
      })
      .filter((x): x is { alias: string; expansion: string; shell: boolean } => x !== null);
  }
}
