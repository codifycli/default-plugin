import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  RefreshContext,
  Resource,
  ResourceSettings,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';

import { FileUtils } from '../../../utils/file-utils.js';
import { assertSafeDoubleQuotedShellValue } from '../../../utils/shell-escape.js';
import { fromWindowsEnvValue, readUserVariables, removeUserVariable, setUserVariable } from '../../../utils/windows-env.js';
import { checkValue } from '../env-var/env-var-resource.js';

/** SAFE_DOUBLE_QUOTED_VALUE_REGEX, with backslashes for Windows paths (checkValue rejects them on macOS and Linux) */
const VALUE_REGEX = /^(?:[^\n\r"$`]|\$[A-Z_a-z]\w*|\$\{[A-Z_a-z]\w*\})*$/;

const ENV_DECLARATION_REGEX = /^\s*export\s+([A-Z_a-z][A-Z0-9_a-z]*)\s*=\s*(["']?)(.+?)\2\s*(?:#.*)?$/gm;

export const schema = z.object({
  vars: z
    .array(z.object({
      variable: z.string()
        .regex(/^[A-Z_a-z]\w*$/, 'The environment variable name may only contain letters, numbers and underscores and cannot start with a number')
        .describe('Name of the variable (e.g. PNPM_HOME).'),
      value: z.string()
        .regex(VALUE_REGEX, 'The environment variable value may only contain plain characters and simple variable references ($NAME or ${NAME}). Command substitution, backticks, quotes and new lines are not allowed')
        .describe('Value of the variable (e.g. $HOME/.local/share/pnpm). Backslashes only on Windows (C:\\tools).'),
    }).superRefine((variable, context) => checkValue(variable.value, context)))
    .describe('Variables to set, each with a name and a value.')
    .optional(),
  declarationsOnly: z
    .boolean()
    .optional()
    .describe('Only look at variables exported in your shell startup files and ignore ones set elsewhere. Defaults to true.'),
})
  .describe('Sets several environment variables in one block: export lines in your shell startup file (.zshrc, .bashrc) on macOS and Linux, user environment variables on Windows.');

export type EnvVarsConfig = z.infer<typeof schema>;

interface EnvDeclaration {
  variable: string;
  value: string;
}

const defaultConfig: Partial<EnvVarsConfig> = {
  vars: [],
}

const exampleNodeTools: ExampleConfig = {
  title: 'Node.js tool paths',
  description: 'Set common environment variables for Node.js-adjacent tools so their binaries are available in a fresh shell.',
  configs: [{
    type: 'env-vars',
    vars: [
      { variable: 'PNPM_HOME', value: '$HOME/Library/pnpm' },
      { variable: 'BUN_INSTALL', value: '$HOME/.bun' },
    ],
  }]
}

const examplePythonPaths: ExampleConfig = {
  title: 'Python environment variables',
  description: 'Declare pyenv and virtualenv root directories so Python version management works correctly on a new machine.',
  configs: [{
    type: 'env-vars',
    vars: [
      { variable: 'PYENV_ROOT', value: '$HOME/.pyenv' },
      { variable: 'VIRTUALENVWRAPPER_PYTHON', value: '/usr/bin/python3' },
    ],
  }]
}

export class EnvVarsResource extends Resource<EnvVarsConfig> {
  // Looked up when used: on Windows it asks PowerShell, and the rc files aren't used there
  get filePaths(): string[] {
    return Utils.getShellRcFiles();
  }

  getSettings(): ResourceSettings<EnvVarsConfig> {
    return {
      id: 'env-vars',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        vars: { canModify: true, key: 'variable', primary: true },
        'vars[*].value': { isSensitive: true },
        declarationsOnly: { default: true, setting: true },
      },
      refreshInput: {
        map(input) {
          if (!input?.vars || input.vars.length === 0) {
            return { vars: [], declarationsOnly: true };
          }
          return input;
        },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['environment-variables', 'export', 'zsh', 'bash'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleNodeTools,
          example2: examplePythonPaths,
        },
      },
    }
  }

  override async refresh(parameters: EnvVarsConfig, context: RefreshContext<EnvVarsConfig>): Promise<Partial<EnvVarsConfig> | null> {
    const declarationMap = Utils.isWindows()
      ? await this.readWindowsVariables(context.originalDesiredConfig?.vars ?? parameters.vars ?? [])
      : await this.readAllDeclarations();
    const vars = [...declarationMap.values()];

    if (context.commandType === 'validationPlan'
      && vars.filter((v) => context.originalDesiredConfig?.vars?.some((d) => d.variable === v.variable)).length === 0
    ) {
      return null;
    }

    if (!vars || vars.length === 0) {
      return null;
    }

    return { vars };
  }

  override async create(plan: CreatePlan<EnvVarsConfig>): Promise<void> {
    if (Utils.isWindows()) {
      await this.addVars(plan.desiredConfig.vars ?? []);
      return;
    }

    const shellRcPath = Utils.getPrimaryShellRc();
    if (!(await FileUtils.fileExists(shellRcPath))) {
      await fs.writeFile(shellRcPath, '', { encoding: 'utf8' });
    }

    await this.addVars(plan.desiredConfig.vars ?? []);
  }

  override async modify(pc: ParameterChange<EnvVarsConfig>, plan: ModifyPlan<EnvVarsConfig>): Promise<void> {
    if (pc.name !== 'vars') {
      return;
    }

    const shellRcPath = Utils.isWindows() ? undefined : Utils.getPrimaryShellRc();
    if (shellRcPath && !(await FileUtils.fileExists(shellRcPath))) {
      await fs.writeFile(shellRcPath, '', { encoding: 'utf8' });
    }

    const varsToRemove = (pc.previousValue as EnvDeclaration[])
      ?.filter((p) => pc.newValue?.some((n: EnvDeclaration) => n.variable === p.variable && n.value !== p.value)
        || !pc.newValue?.some((n: EnvDeclaration) => n.variable === p.variable));

    const varsToAdd = (pc.newValue as EnvDeclaration[])
      ?.filter((n) => !pc.previousValue?.some((p: EnvDeclaration) => p.variable === n.variable)
        || pc.previousValue?.some((p: EnvDeclaration) => p.variable === n.variable && p.value !== n.value));

    await this.removeVars(varsToRemove ?? []);
    await this.addVars(varsToAdd ?? []);
  }

  override async destroy(plan: DestroyPlan<EnvVarsConfig>): Promise<void> {
    await this.removeVars(plan.currentConfig.vars ?? []);
  }

  private async addVars(vars: EnvDeclaration[]): Promise<void> {
    if (Utils.isWindows()) {
      for (const { variable, value } of vars) {
        await setUserVariable(variable, value);
      }

      return;
    }

    for (const { variable, value } of vars) {
      await FileUtils.addToStartupFile(this.declarationString(variable, value));
    }
  }

  private async removeVars(vars: EnvDeclaration[]): Promise<void> {
    if (Utils.isWindows()) {
      // A changed variable is removed, then set again with its new value
      for (const { variable } of vars) {
        await removeUserVariable(variable);
      }

      return;
    }

    for (const { variable, value } of vars) {
      const declaration = this.declarationString(variable, value);

      for (const filePath of this.filePaths) {
        if (!(await FileUtils.fileExists(filePath))) {
          continue;
        }

        const contents = await fs.readFile(filePath, 'utf8');
        if (contents.includes(declaration)) {
          await FileUtils.removeLineFromFile(filePath, declaration);
          break;
        }
      }
    }
  }

  /**
   * Windows: every user variable (except Path), with values written like the config when they are the same. The
   * framework keeps the declared ones (declarationsOnly).
   */
  private async readWindowsVariables(desired: EnvDeclaration[]): Promise<Map<string, EnvDeclaration>> {
    const map = new Map<string, EnvDeclaration>();
    for (const [stored, value] of await readUserVariables()) {
      // Windows names ignore case: use the config's spelling
      const wanted = desired.find((d) => d.variable.toLowerCase() === stored.toLowerCase());
      const variable = wanted?.variable ?? stored;
      map.set(variable, { variable, value: fromWindowsEnvValue(value, wanted?.value) });
    }

    return map;
  }

  private async readAllDeclarations(): Promise<Map<string, EnvDeclaration>> {
    const map = new Map<string, EnvDeclaration>();

    for (const filePath of this.filePaths) {
      if (!(await FileUtils.fileExists(filePath))) {
        continue;
      }

      const contents = await fs.readFile(filePath, 'utf8');
      for (const decl of this.findAllDeclarations(contents)) {
        map.set(decl.variable, decl);
      }
    }

    return map;
  }

  findAllDeclarations(contents: string): EnvDeclaration[] {
    const results: EnvDeclaration[] = [];
    const matches = contents.matchAll(ENV_DECLARATION_REGEX);

    for (const match of matches) {
      const [, variable, , value] = match;
      if (variable === 'PATH') {
        continue;
      }
      results.push({ variable, value });
    }

    return results;
  }

  private declarationString(variable: string, value: string): string {
    // The value is placed inside double quotes in the shell startup file. Reject anything the shell would evaluate.
    if (!/^[A-Z_a-z]\w*$/.test(variable)) {
      throw new Error(`Invalid env var name ${JSON.stringify(variable)}`);
    }

    assertSafeDoubleQuotedShellValue(value, `value for env var ${variable}`);
    return `export ${variable}="${value}"`;
  }
}
