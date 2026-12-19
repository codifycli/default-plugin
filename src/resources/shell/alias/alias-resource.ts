import {
  ApplyNotes,
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  getPty,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';

import { FileUtils } from '../../../utils/file-utils.js';
import { shellArg } from '../../../utils/shell-escape.js';

export const schema = z.object({
  alias: z.string().regex(new RegExp('^[^ 	\n/\\$`=|&;()<>\'"]*$')).describe('Name of the alias, the word you type (e.g. gs).'),
  value: z.string().optional().describe('Command the alias runs (e.g. git status).'),
})
  .describe('Creates a shell alias, a short name for a command, and saves it in your shell startup file (.zshrc, .bashrc).');

export type AliasConfig = z.infer<typeof schema>;

const defaultConfig: Partial<AliasConfig> = {
  alias: '<Replace me here!>',
  value: '<Replace me here!>'
}

const exampleGitAlias: ExampleConfig = {
  title: 'Git alias',
  description: 'A single shortcut for a common Git operation.',
  configs: [{
    type: 'alias',
    alias: 'gs',
    value: 'git status',
  }]
}

const exampleSystemAlias: ExampleConfig = {
  title: 'System alias',
  description: 'A single alias for a common system task or safer default.',
  configs: [{
    type: 'alias',
    alias: 'rm',
    value: 'rm -i',
  }]
}

export class AliasResource extends Resource<AliasConfig> {
  getSettings(): ResourceSettings<AliasConfig> {
    return {
      id: 'alias',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        value: { canModify: true, primary: true }
      },
      allowMultiple: {
        identifyingParameters: ['alias'],
      },
      import: {
        disabled: true,
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['zsh', 'bash', 'shortcuts'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleGitAlias,
          example2: exampleSystemAlias,
        },
      },
    }
  }

  override async refresh(parameters: Partial<AliasConfig>): Promise<Partial<AliasConfig> | null> {
    const $ = getPty();

    const { alias: desired } = parameters;
    const { data, status } = await $.spawnSafe(`alias ${shellArg(desired!)}`)

    if (status === SpawnStatus.ERROR) {
      return null;
    }

    const matchedAlias = data.split(/\n/g)
      .find((l) => {
        const firstEqualIndex = l.indexOf('=');
        const name = l.slice(0, firstEqualIndex);
        return name.endsWith(desired!);
      });

    if (!matchedAlias) {
      return null;
    }

    const aliasMatch = matchedAlias.match(/^(?:alias\s+)?([^=]+)='?(.*?)'?$/);
    if (!aliasMatch) {
      return null;
    }

    const name = aliasMatch[1].trim();
    const value = this.unescapeAliasValue(aliasMatch[2].trim());

    return {
      alias: name,
      value,
    }
  }

  override async create(plan: CreatePlan<AliasConfig>): Promise<void> {
    const shellRcPath = Utils.getPrimaryShellRc();

    if (!(await FileUtils.fileExists(shellRcPath))) {
      await fs.writeFile(shellRcPath, '', { encoding: 'utf8' });
    }

    const { alias, value } = plan.desiredConfig as Required<AliasConfig>;
    const aliasString = this.aliasString(alias, value);

    await FileUtils.addToStartupFile(aliasString);

    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED);
  }

  async modify(pc: ParameterChange<AliasConfig>, plan: ModifyPlan<AliasConfig>): Promise<void> {
    if (pc.name !== 'value') {
      return;
    }

    const { alias, value } = plan.currentConfig as Required<AliasConfig>;
    const aliasInfo = await this.findAlias(alias, value);
    if (!aliasInfo) {
      throw new Error(`Unable to find alias: ${alias} on the system. Codify isn't able to search all locations on the system. Please delete the alias manually and re-run Codify.`);
    }

    const aliasString = this.aliasString(alias, value);
    const aliasStringShort = this.aliasStringShort(alias, value);

    const lines = aliasInfo.contents.trimEnd().split(/\n/)

    const aliasLineNum = lines
      .findIndex((l) => l.trim() === aliasStringShort || l.trim() === aliasString);
    if (aliasLineNum === -1) {
      throw new Error(`Unable to modify Alias. Cannot find line ${aliasString} in ${aliasInfo.path}. Please delete the alias manually and re-run Codify.`);
    }
    
    const newAlias = this.aliasString(plan.desiredConfig.alias, plan.desiredConfig.value!);
    lines.splice(aliasLineNum, 1, newAlias);
    
    await fs.writeFile(aliasInfo.path, lines.join('\n'), 'utf8');

    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED);
  }

  async destroy(plan: DestroyPlan<AliasConfig>): Promise<void> {
    const { alias, value } = plan.currentConfig as Required<AliasConfig>;
    const aliasInfo = await this.findAlias(alias, value);
    if (!aliasInfo) {
      throw new Error(`Unable to find alias: ${alias} on the system. Codify isn't able to search all locations on the system. Please delete the alias manually and re-run Codify.`);
    }

    const aliasString = this.aliasString(alias, value);
    const aliasStringShort = this.aliasStringShort(alias, value);
    
    await FileUtils.removeLineFromFile(aliasInfo.path, aliasString);
    await FileUtils.removeLineFromFile(aliasInfo.path, aliasStringShort);

    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED);
  }

  private async findAlias(alias: string, value: string): Promise<{ path: string; contents: string; } | null> {
    const paths = Utils.getShellRcFiles();

    const aliasString = this.aliasString(alias, value);
    const aliasStringShort = this.aliasStringShort(alias, value);

    for (const path of paths) {
      if (await FileUtils.fileExists(path)) {
        const fileContents = await fs.readFile(path, 'utf8');

        if (fileContents.includes(aliasString) || fileContents.includes(aliasStringShort)) {
          return {
            path,
            contents: fileContents,
          }
        }
      }
    }

    return null;
  }

  private aliasString(alias: string, value: string): string {
    return `alias ${alias}='${this.escapeAliasValue(value)}'`
  }

  private aliasStringShort(alias: string, value: string): string {
    return `alias ${alias}=${value}`
  }

  // Escapes single quotes for embedding inside a single-quoted shell string:
  // close the quote, insert an escaped quote, reopen the quote (POSIX ' -> '\'')
  private escapeAliasValue(value: string): string {
    return value.replace(/'/g, `'\\''`);
  }

  // Reverses escapeAliasValue when parsing alias output the shell echoes back
  private unescapeAliasValue(value: string): string {
    return value.replace(/'\\''/g, `'`);
  }
}
