import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  Utils,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';

import { FileUtils } from '../../../utils/file-utils.js';
import { assertSafeDoubleQuotedShellValue, isSafeDoubleQuotedShellValue, UNSAFE_SHELL_VALUE_MESSAGE } from '../../../utils/shell-escape.js';
import {
  findVariable,
  fromWindowsEnvValue,
  isValidWindowsEnvValue,
  readUserVariables,
  removeUserVariable,
  setUserVariable,
} from '../../../utils/windows-env.js';

export const schema = z.object({
  variable: z.string().regex(new RegExp('^[A-Z_a-z][A-Z0-9_a-z]*$')).describe('Name of the variable (e.g. PNPM_HOME).'),
  // Backslashes are allowed by the pattern for Windows paths; checkValue rejects them on macOS and Linux
  value: z.string().regex(new RegExp('^(?:[^\\n\\r"$`]|\\$[A-Z_a-z]\\w*|\\$\\{[A-Z_a-z]\\w*\\})*$')).describe('Value of the variable (e.g. $HOME/.local/share/pnpm). Plain text and variable references ($NAME or ${NAME}) only: command substitution, backticks, quotes and new lines aren\'t allowed, and backslashes only on Windows (C:\\tools).'),
})
  .superRefine((config, context) => checkValue(config.value, context))
  .describe('Sets one environment variable: an export line in your shell startup file (.zshrc, .bashrc) on macOS and Linux, a user environment variable on Windows.');

/** The value rules that depend on the OS: macOS and Linux write it inside double quotes in a shell startup file */
export function checkValue(value: string | undefined, context: z.RefinementCtx, windows = Utils.isWindows()): void {
  if (value === undefined) {
    return;
  }

  if (windows ? !isValidWindowsEnvValue(value) : !isSafeDoubleQuotedShellValue(value)) {
    context.addIssue({
      code: 'custom',
      path: ['value'],
      message: windows ? 'The value can\'t contain new lines' : `The value ${UNSAFE_SHELL_VALUE_MESSAGE}`,
    });
  }
}

export type EnvVarConfig = z.infer<typeof schema>;

const ENV_DECLARATION_REGEX = /^\s*export\s+([A-Z_a-z][A-Z0-9_a-z]*)\s*=\s*(["']?)(.+?)\2\s*(?:#.*)?$/gm;

const defaultConfig: Partial<EnvVarConfig> = {
  variable: '<Replace me here!>',
  value: '<Replace me here!>',
}

const examplePnpmHome: ExampleConfig = {
  title: 'Set PNPM_HOME',
  description: 'Declare the PNPM_HOME environment variable so pnpm global binaries are available in a new shell.',
  configs: [{
    type: 'env-var',
    variable: 'PNPM_HOME',
    value: '$HOME/Library/pnpm',
  }]
}

const exampleAsdfDataDir: ExampleConfig = {
  title: 'Set ASDF_DATA_DIR',
  description: 'Override the default asdf data directory to a custom location.',
  configs: [{
    type: 'env-var',
    variable: 'ASDF_DATA_DIR',
    value: '$HOME/.asdf',
  }]
}

export class EnvVarResource extends Resource<EnvVarConfig> {
  // Looked up when used: on Windows it asks PowerShell, and the rc files aren't used there
  private get filePaths(): string[] {
    return Utils.getShellRcFiles();
  }

  getSettings(): ResourceSettings<EnvVarConfig> {
    return {
      id: 'env-var',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        value: { canModify: true, isSensitive: true },
      },
      allowMultiple: {
        identifyingParameters: ['variable'],
      },
      import: {
        disabled: true,
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['environment-variable', 'export', 'zsh', 'bash'],
        defaultConfig,
        exampleConfigs: {
          example1: examplePnpmHome,
          example2: exampleAsdfDataDir,
        },
      },
    }
  }

  override async refresh(parameters: Partial<EnvVarConfig>): Promise<Partial<EnvVarConfig> | null> {
    if (Utils.isWindows()) {
      const stored = findVariable(await readUserVariables(), parameters.variable!);
      return stored === undefined ? null : { variable: parameters.variable, value: fromWindowsEnvValue(stored, parameters.value) };
    }

    for (const filePath of this.filePaths) {
      if (!(await FileUtils.fileExists(filePath))) {
        continue;
      }

      const contents = await fs.readFile(filePath, 'utf8');
      const declarations = this.findAllDeclarations(contents);
      const found = declarations.find((d) => d.variable === parameters.variable);

      if (found) {
        return found;
      }
    }

    return null;
  }

  override async create(plan: CreatePlan<EnvVarConfig>): Promise<void> {
    if (Utils.isWindows()) {
      await setUserVariable(plan.desiredConfig.variable, plan.desiredConfig.value);
      return;
    }

    const shellRcPath = Utils.getPrimaryShellRc();
    if (!(await FileUtils.fileExists(shellRcPath))) {
      await fs.writeFile(shellRcPath, '', { encoding: 'utf8' });
    }

    await FileUtils.addToStartupFile(this.declarationString(plan.desiredConfig.variable, plan.desiredConfig.value));
  }

  override async modify(pc: ParameterChange<EnvVarConfig>, plan: ModifyPlan<EnvVarConfig>): Promise<void> {
    if (pc.name !== 'value') {
      return;
    }

    if (Utils.isWindows()) {
      await setUserVariable(plan.desiredConfig.variable, plan.desiredConfig.value);
      return;
    }

    const { variable, value } = plan.currentConfig;
    const found = await this.findDeclaration(variable, value);
    if (!found) {
      throw new Error(`Unable to find env var declaration: ${variable}. Please remove it manually and re-run Codify.`);
    }

    const lines = found.contents.trimEnd().split(/\n/);
    const lineIndex = lines.findIndex((l) => l.trim() === this.declarationString(variable, value));
    if (lineIndex === -1) {
      throw new Error(`Unable to find line for ${variable} in ${found.path}. Please remove it manually and re-run Codify.`);
    }

    lines.splice(lineIndex, 1, this.declarationString(plan.desiredConfig.variable, plan.desiredConfig.value));
    await fs.writeFile(found.path, lines.join('\n'), 'utf8');
  }

  override async destroy(plan: DestroyPlan<EnvVarConfig>): Promise<void> {
    const { variable, value } = plan.currentConfig;
    if (Utils.isWindows()) {
      await removeUserVariable(variable);
      return;
    }

    const found = await this.findDeclaration(variable, value);
    if (!found) {
      throw new Error(`Unable to find env var declaration: ${variable}. Please remove it manually and re-run Codify.`);
    }

    await FileUtils.removeLineFromFile(found.path, this.declarationString(variable, value));
  }

  private async findDeclaration(variable: string, value: string): Promise<{ path: string; contents: string } | null> {
    const declaration = this.declarationString(variable, value);

    for (const filePath of this.filePaths) {
      if (!(await FileUtils.fileExists(filePath))) {
        continue;
      }

      const contents = await fs.readFile(filePath, 'utf8');
      if (contents.includes(declaration)) {
        return { path: filePath, contents };
      }
    }

    return null;
  }

  findAllDeclarations(contents: string): Array<{ variable: string; value: string }> {
    const results: Array<{ variable: string; value: string }> = [];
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
    assertSafeDoubleQuotedShellValue(value, `value for env var ${variable}`);
    return `export ${variable}="${value}"`;
  }
}
