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
import { escapeSingleQuoted, shellArg } from '../../../utils/shell-escape.js';
import { parseAliasOutput, removeAliasDeclaration } from '../alias-parser.js';
import { addPowerShellAlias, readPowerShellAliases, removePowerShellAlias } from '../alias-powershell.js';

export const schema = z.object({
  alias: z.string().regex(new RegExp('^[^ 	\n/\\$`=|&;()<>\'"]*$')).describe('Name of the alias, the word you type (e.g. gs).'),
  value: z.string().optional().describe('Command the alias runs (e.g. git status).'),
})
  .describe('Creates a shell alias, a short name for a command, and saves it in your shell startup file (.zshrc, .bashrc), or on Windows as a function in your PowerShell profile.');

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
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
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
    const { alias: desired } = parameters;
    if (Utils.isWindows()) {
      const matched = (await readPowerShellAliases()).find((a) => a.alias === desired);
      return matched ? { alias: matched.alias, value: matched.value } : null;
    }

    const $ = getPty();
    const { data, status } = await $.spawnSafe(`alias ${shellArg(desired!)}`)

    if (status === SpawnStatus.ERROR) {
      return null;
    }

    const matched = parseAliasOutput(data).find((a) => a.alias === desired);
    if (!matched) {
      return null;
    }

    return {
      alias: matched.alias,
      value: matched.value,
    }
  }

  override async create(plan: CreatePlan<AliasConfig>): Promise<void> {
    if (Utils.isWindows()) {
      await addPowerShellAlias(plan.desiredConfig.alias, plan.desiredConfig.value!);
      return;
    }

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

    // The new line is added even when the old one can't be found: it comes last, so it takes effect
    const { alias, value } = plan.currentConfig as Required<AliasConfig>;
    if (Utils.isWindows()) {
      await removePowerShellAlias(alias, value);
      await addPowerShellAlias(plan.desiredConfig.alias, plan.desiredConfig.value!);
      return;
    }

    if (!(await removeAliasDeclaration(alias, value))) {
      Utils.log(`Unable to find the declaration of alias ${alias} in your shell startup files. Codify added the new value after it, so it takes effect, but you may want to delete the old one by hand.`);
    }

    await FileUtils.addToStartupFile(this.aliasString(plan.desiredConfig.alias, plan.desiredConfig.value!));

    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED);
  }

  async destroy(plan: DestroyPlan<AliasConfig>): Promise<void> {
    const { alias, value } = plan.currentConfig as Required<AliasConfig>;
    if (Utils.isWindows()) {
      await removePowerShellAlias(alias, value);
      return;
    }

    if (!(await removeAliasDeclaration(alias, value))) {
      throw new Error(`Unable to find the declaration of alias ${alias} in your shell startup files. Codify can't search every place an alias can be defined, so please delete it by hand and run Codify again.`);
    }

    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED);
  }

  private aliasString(alias: string, value: string): string {
    return `alias ${alias}='${escapeSingleQuoted(value)}'`
  }
}
