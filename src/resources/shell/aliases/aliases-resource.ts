import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  RefreshContext,
  Resource,
  ResourceSettings,
  SpawnStatus,
  getPty,
  z,
  Utils
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';

import { FileUtils } from '../../../utils/file-utils.js';
import os from 'node:os';
import path from 'node:path';
import { escapeSingleQuoted, SAFE_ALIAS_NAME_REGEX } from '../../../utils/shell-escape.js';
import { AliasDefinition, findAliasDeclarations, parseAliasOutput, removeAliasDeclaration } from '../alias-parser.js';
import { addPowerShellAlias, readPowerShellAliases, removePowerShellAlias } from '../alias-powershell.js';

type AliasDeclaration = AliasDefinition;

export const schema = z.object({
  aliases: z
    .array(z.object({
      alias: z.string()
        .regex(SAFE_ALIAS_NAME_REGEX, 'The alias name cannot contain whitespace or any of / \\ $ ` = | & ; ( ) < > \' "')
        .describe('Name of the alias, the word you type (e.g. gs).'),
      value: z.string().describe('Command the alias runs (e.g. git status).'),
    }))
    .describe('Aliases to create, each with a name and the command it runs.')
    .optional(),
  declarationsOnly: z.boolean().optional().describe('Only look at aliases written in your shell startup files and ignore ones defined elsewhere, for example by oh-my-zsh plugins. Defaults to true.'),
})
  .describe('Manages several shell aliases (short names for commands) in one block, saved in your shell startup file (.zshrc, .bashrc), or on Windows as functions in your PowerShell profile.');

export type AliasesConfig = z.infer<typeof schema>;

const defaultConfig: Partial<AliasesConfig> = {
  aliases: [],
}

const exampleGitAliases: ExampleConfig = {
  title: 'Git aliases',
  description: 'Shortcuts for everyday Git work: checking status, staging, committing, pushing and viewing history.',
  configs: [{
    type: 'aliases',
    aliases: [
      { alias: 'gs', value: 'git status' },
      { alias: 'ga', value: 'git add .' },
      { alias: 'gc', value: 'git commit -m' },
      { alias: 'gp', value: 'git push origin HEAD' },
      { alias: 'gl', value: 'git log --oneline --graph --decorate' },
    ],
  }]
}

const exampleSystemAliases: ExampleConfig = {
  title: 'System and safety shortcuts',
  description: 'Aliases for common system tasks and safer defaults: clearing the screen, confirming deletions, and checking disk and process usage.',
  configs: [{
    type: 'aliases',
    aliases: [
      { alias: 'c', value: 'clear' },
      { alias: 'rm', value: 'rm -i' },
      { alias: 'dfh', value: 'df -h' },
      { alias: 'psg', value: 'ps aux | grep -v grep | grep' },
    ],
  }]
}

export class AliasesResource extends Resource<AliasesConfig> {
  // Looked up when used: on Windows it asks PowerShell, and the rc files aren't used there
  get filePaths(): string[] {
    return Utils.getShellRcFiles();
  }

  getSettings(): ResourceSettings<AliasesConfig> {
    return {
      id: 'aliases',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        aliases: { canModify: true, key: 'alias', primary: true },
        declarationsOnly: { default: true, setting: true },
      },
      refreshInput: {
        map(input) {
          if ((input.aliases?.length === 0 || !input?.aliases) && input?.aliases === undefined) {
            return { aliases: [], declarationsOnly: true };
          }

          return input;
        },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['zsh', 'bash', 'shortcuts'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleGitAliases,
          example2: exampleSystemAliases,
        },
      },
    }
  }

  override async refresh(parameters: AliasesConfig, context: RefreshContext<AliasesConfig>): Promise<Partial<AliasesConfig> | null> {
    let aliases: AliasDeclaration[];
    if (Utils.isWindows()) {
      // Only the aliases in the PowerShell profiles (as if declarationsOnly were always on)
      aliases = await readPowerShellAliases();
    } else {
      const $ = getPty();
      const { data, status } = await $.spawnSafe('alias', { interactive: true });
      if (status === SpawnStatus.ERROR) {
        return null;
      }

      aliases = parseAliasOutput(data);
    }

    if (parameters.declarationsOnly && !Utils.isWindows()) {
      const aliasDeclarations: AliasDeclaration[] = [];
      for (const file of this.filePaths) {
        if (await FileUtils.fileExists(file)) {
          aliasDeclarations.push(...findAliasDeclarations(await fs.readFile(file, 'utf8')));
        }
      }

      aliases = aliases.filter((a) => aliasDeclarations.some((d) => d.alias === a.alias));
    }

    // If validation plan and no aliases match, return null
    if (context.commandType === 'validationPlan'
      && aliases.filter((a) =>
        context.originalDesiredConfig?.aliases?.some((d) => d.alias === a.alias)).length === 0
    ) {
      return null;
    }

    if (!aliases || aliases.length === 0) {
      return null;
    }

    return {
      aliases,
    }
  }

  override async create(plan: CreatePlan<AliasesConfig>): Promise<void> {
    const shellRcPath = Utils.isWindows() ? undefined : Utils.getPrimaryShellRc();

    if (shellRcPath && !(await FileUtils.fileExists(shellRcPath))) {
      await fs.writeFile(shellRcPath, '', { encoding: 'utf8' });
    }

    await this.addAliases(plan.desiredConfig.aliases ?? []);
  }

  async modify(pc: ParameterChange<AliasesConfig>, plan: ModifyPlan<AliasesConfig>): Promise<void> {
    const shellRcPath = Utils.isWindows() ? undefined : Utils.getPrimaryShellRc();

    if (shellRcPath && !(await FileUtils.fileExists(shellRcPath))) {
      await fs.writeFile(shellRcPath, '', { encoding: 'utf8' });
    }

    const { isStateful } = plan;
    if (isStateful) {
      const aliasesToRemove = pc.previousValue
        ?.filter((a: AliasDeclaration) => !pc.newValue?.some((c: AliasDeclaration) => c.alias === a.alias)
          || pc.newValue?.some((c: AliasDeclaration) => c.alias === a.alias && c.value !== a.value)
        );
      const aliasesToAdd = pc.newValue
        ?.filter((a: AliasDeclaration) => !pc.previousValue?.some((c: AliasDeclaration) => c.alias === a.alias));

      await this.removeAliases(aliasesToRemove);
      await this.addAliases(aliasesToAdd);
    } else {
      const aliasesToRemove = pc.previousValue
        ?.filter((a: AliasDeclaration) => pc.newValue?.some((c: AliasDeclaration) => c.alias === a.alias && c.value !== a.value));

      const aliasesToAdd = pc.newValue
        ?.filter((a: AliasDeclaration) => !pc.previousValue?.some((c: AliasDeclaration) => c.alias === a.alias)
        || pc.previousValue?.some((c: AliasDeclaration) => c.alias === a.alias && c.value !== a.value));

      await this.removeAliases(aliasesToRemove);
      await this.addAliases(aliasesToAdd);
    }
  }

  async destroy(plan: DestroyPlan<AliasesConfig>): Promise<void> {
    await this.removeAliases(plan.currentConfig.aliases ?? []);
  }

  private aliasString(alias: string, value: string): string {
    if (!SAFE_ALIAS_NAME_REGEX.test(alias)) {
      throw new Error(`Invalid alias name ${JSON.stringify(alias)}`);
    }

    // The value is placed inside single quotes in the shell startup file
    return `alias ${alias}='${escapeSingleQuoted(value)}'`
  }

  private async removeAliases(aliasesToRemove: Array<{ alias: string; value: string }>): Promise<void> {
    for (const { alias, value } of aliasesToRemove ?? []) {
      if (Utils.isWindows()) {
        await removePowerShellAlias(alias, value);
        continue;
      }

      if (!(await removeAliasDeclaration(alias, value))) {
        Utils.log(`Unable to find the declaration of alias ${alias} in your shell startup files. Codify can't search every place an alias can be defined, so please delete it by hand and run Codify again.`);
      }
    }
  }

  private async addAliases(aliasesToAdd: Array<{ alias: string; value: string }>): Promise<void> {
    for (const { alias, value } of aliasesToAdd ?? []) {
      if (Utils.isWindows()) {
        await addPowerShellAlias(alias, value);
        continue;
      }

      const aliasString = this.aliasString(alias, value);
      await FileUtils.addToStartupFile(aliasString);
    }
  }
}
