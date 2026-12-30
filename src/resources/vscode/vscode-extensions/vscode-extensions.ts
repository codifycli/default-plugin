import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';

import { getCodeBinary } from '../extensions-parameter.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { outputLines, programCommand } from '../../../utils/windows-paths.js';

export const schema = z
  .object({
    extensions: z
      .array(z.string())
      .describe('IDs of the extensions to install (e.g. ["ms-python.python", "charliermarsh.ruff"]). Installed extensions that aren\'t listed stay.'),
    directory: z
      .string()
      .optional()
      .describe('Directory VS Code is installed in, on macOS. Defaults to /Applications.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/vscode/vscode-extensions/README.md' })
  .describe('Installs a list of extensions into an existing VS Code install. Declare it several times, for example one list per language, and give each a name. Only the extensions it lists are managed.');

export type VscodeExtensionsConfig = z.infer<typeof schema>;

const defaultConfig: Partial<VscodeExtensionsConfig> = {
  extensions: [],
};

const examplePython: ExampleConfig = {
  title: 'Python extensions for VS Code',
  description: 'Add the Python and Ruff extensions to VS Code without touching the extensions you already have.',
  configs: [
    {
      type: 'vscode-extensions',
      name: 'python',
      extensions: ['ms-python.python', 'charliermarsh.ruff'],
    },
  ],
};

const exampleWithVscode: ExampleConfig = {
  title: 'VS Code with per-language extensions',
  description: 'Install VS Code with general extensions, then keep each language\'s extensions in its own list so they can be added or removed together.',
  configs: [
    {
      type: 'vscode',
      extensions: ['eamodio.gitlens', 'editorconfig.editorconfig'],
    },
    {
      type: 'vscode-extensions',
      name: 'javascript',
      extensions: ['dbaeumer.vscode-eslint', 'esbenp.prettier-vscode'],
    },
    {
      type: 'vscode-extensions',
      name: 'go',
      extensions: ['golang.go'],
    },
  ],
};

export class VscodeExtensionsResource extends Resource<VscodeExtensionsConfig> {
  getSettings(): ResourceSettings<VscodeExtensionsConfig> {
    return {
      id: 'vscode-extensions',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      dependencies: ['vscode'],
      allowMultiple: {
        // refresh only returns the extensions of the declaration being planned, so the result always belongs to it.
        // Without a matcher, matching falls back to the required parameters (`extensions`) and compares whole lists.
        matcher: () => true,
      },
      parameterSettings: {
        directory: { type: 'directory', default: '/Applications', setting: true },
        // A plain parameter (not a stateful one): the declaration only exists while one of its extensions is
        // installed, so refresh needs the list to tell whether it exists (and a destroy can be confirmed)
        extensions: { canModify: true, isElementEqual: (a: string, b: string) => a.toLowerCase() === b.toLowerCase() },
      },
      registry: {
        category: ResourceCategory.EDITORS_IDES,
        keywords: ['visual-studio-code', 'editor', 'plugins'],
        homepage: 'https://code.visualstudio.com',
        defaultConfig,
        exampleConfigs: {
          example1: examplePython,
          example2: exampleWithVscode,
        },
      },
    };
  }

  override async refresh(parameters: Partial<VscodeExtensionsConfig>): Promise<Partial<VscodeExtensionsConfig> | null> {
    if (!(await this.isCodeAvailable(parameters.directory))) {
      return null;
    }

    const installed = await this.listInstalled(parameters.directory);
    if (installed === null) {
      return null;
    }

    // Only the extensions this declaration lists. It doesn't exist when none of them are installed.
    const extensions = (parameters.extensions ?? [])
      .filter((ext) => installed.some((i) => i.toLowerCase() === ext.toLowerCase()));
    return extensions.length > 0 ? { extensions } : null;
  }

  override async create(plan: CreatePlan<VscodeExtensionsConfig>): Promise<void> {
    const { directory, extensions } = plan.desiredConfig;
    if (!(await this.isCodeAvailable(directory))) {
      throw new Error('VS Code is not installed. Add a vscode resource to install it first.');
    }

    await this.install(extensions, directory);
  }

  override async modify(pc: ParameterChange<VscodeExtensionsConfig>, plan: ModifyPlan<VscodeExtensionsConfig>): Promise<void> {
    if (pc.name !== 'extensions') {
      return;
    }

    const previous: string[] = pc.previousValue ?? [];
    const next: string[] = pc.newValue ?? [];
    const has = (list: string[], ext: string) => list.some((e) => e.toLowerCase() === ext.toLowerCase());

    await this.uninstall(previous.filter((ext) => !has(next, ext)), plan.desiredConfig.directory);
    await this.install(next.filter((ext) => !has(previous, ext)), plan.desiredConfig.directory);
  }

  override async destroy(plan: DestroyPlan<VscodeExtensionsConfig>): Promise<void> {
    // Uninstalls the listed extensions. VS Code itself is left installed.
    await this.uninstall(plan.currentConfig.extensions ?? [], plan.currentConfig.directory);
  }

  private async listInstalled(directory?: string): Promise<string[] | null> {
    const $ = getPty();
    const { data, status } = await $.spawnSafe(programCommand(getCodeBinary(directory), ['--list-extensions']), { interactive: true });
    if (status !== SpawnStatus.SUCCESS || data == null) {
      return null;
    }

    return outputLines(data);
  }

  private async install(extensions: string[], directory?: string): Promise<void> {
    const $ = getPty();
    for (const ext of extensions) {
      await $.spawn(programCommand(getCodeBinary(directory), ['--install-extension', ext, '--force']), { interactive: true });
    }
  }

  private async uninstall(extensions: string[], directory?: string): Promise<void> {
    const $ = getPty();
    for (const ext of extensions) {
      await $.spawnSafe(programCommand(getCodeBinary(directory), ['--uninstall-extension', ext]), { interactive: true });
    }
  }

  private async isCodeAvailable(directory?: string): Promise<boolean> {
    const code = getCodeBinary(directory);

    // macOS: the CLI inside the app bundle. Windows: the code.cmd of an install, when one was found
    if (Utils.isMacOS() || (Utils.isWindows() && code !== 'code')) {
      try {
        await fs.access(code);
        return true;
      } catch {
        return false;
      }
    }

    const $ = getPty();
    const { status } = await $.spawnSafe(
      Utils.isWindows() ? 'Get-Command code.cmd -ErrorAction Stop | Out-Null' : `command -v ${shellArg(code)}`,
      { interactive: true },
    );
    return status === SpawnStatus.SUCCESS;
  }
}
