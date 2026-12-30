import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  getPty,
  ModifyPlan,
  ParameterChange,
  RefreshContext,
  resolvePathWithVariables,
  Resource,
  ResourceSettings,
  Utils,
  FileUtils,
  readUserPath,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { assertSafeDoubleQuotedShellValue, isSafeDoubleQuotedShellValue, UNSAFE_SHELL_VALUE_MESSAGE } from '../../../utils/shell-escape.js';
import { untildify } from '../../../utils/untildify.js';
import { isValidWindowsPathEntry, storedEntriesFor, windowsPathEntries } from './path-windows.js';

// Backslashes are allowed by the pattern for Windows paths; checkPaths rejects them on macOS and Linux
const PATH_VALUE_REGEX = new RegExp('^(?:[^\\n\\r"$`]|\\$[A-Z_a-z]\\w*|\\$\\{[A-Z_a-z]\\w*\\})*$');

/** The rules that depend on the OS: macOS and Linux write the directory into a shell startup file, Windows into Path */
export function checkPaths(config: { path?: string; paths?: string[] }, context: z.RefinementCtx, windows = Utils.isWindows()): void {
  for (const value of [config.path, ...(config.paths ?? [])]) {
    if (value === undefined) {
      continue;
    }

    if (windows ? !isValidWindowsPathEntry(value) : !isSafeDoubleQuotedShellValue(value)) {
      context.addIssue({
        code: 'custom',
        message: windows ? `${value} can't be added to Path: it contains a ; or a new line` : `The path ${UNSAFE_SHELL_VALUE_MESSAGE}`,
      });
    }
  }
}

export const schema = z.object({
  path: z.string().regex(PATH_VALUE_REGEX).optional().describe('A directory to add to PATH. Can\'t be combined with paths.'),
  paths: z.array(z.string().regex(PATH_VALUE_REGEX)).optional().describe('Directories to add to PATH. Can\'t be combined with path.'),
  prepend: z.boolean().optional().describe('Add the directories to the start of PATH instead of the end, so they win over directories already on it. Defaults to false.'),
  declarationsOnly: z.boolean().default(false).describe('Only count directories added by a line in your shell startup files, instead of everything in the current PATH. Always on in stateful mode.'),
})
  .superRefine((config, context) => checkPaths(config, context))
  .describe('Adds directories to PATH for good: an export line in your shell startup file (.zshrc, .bashrc) on macOS and Linux, your user Path on Windows.');

export type PathConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PathConfig> = {
  paths: [],
  declarationsOnly: true,
}

const exampleConfig: ExampleConfig = {
  title: 'Example path config',
  configs: [{
    type: 'path',
    paths: ['~/.local', '~/bin'],
    declarationsOnly: true,
  }]
}

export class PathResource extends Resource<PathConfig> {
  private readonly PATH_DECLARATION_REGEX = /((export PATH=)|(path\+=\()|(path=\())(.+?)(?:[\n;]|$)/g;
  // Looked up when used: on Windows it asks PowerShell, and the rc files aren't used there
  private get filePaths(): string[] {
    return Utils.getShellRcFiles();
  }

  getSettings(): ResourceSettings<PathConfig> {
    return {
      id: 'path',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      dependencies: ['env-var', 'env-vars'],
      parameterSettings: {
        path: { type: 'directory' },
        paths: { canModify: true, type: 'array', itemType: 'directory', primary: true },
        prepend: { default: false, setting: true },
        declarationsOnly: { default: false, setting: true },
      },
      allowMultiple: {
        matcher(desired, current) {
          if (desired.path) {
            return desired.path === current.path;
          }

          const currentPaths = new Set(current.paths)
          return desired.paths?.some((p) => currentPaths.has(p)) ?? false;
        },
        async findAllParameters() {
          return [{
            paths: []
          }]
        }
      },
      refreshInput: {
        map: (input) => {
          if ((input.paths?.length === 0 || !input?.paths) && input?.path === undefined) {
            return { paths: [], declarationsOnly: true };
          }

          return input;
        },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['zsh', 'bash', 'environment'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleConfig,
        },
      },
    }
  }

  override async validate(parameters: Partial<PathConfig>): Promise<void> {
    if (parameters.path && parameters.paths) {
      throw new Error('Both path and paths cannot be specified together')
    }

    if (Utils.isWindows()) {
      return;
    }

    // Paths are written into the shell startup file. Reject anything the shell would evaluate.
    for (const p of [parameters.path, ...(parameters.paths ?? [])]) {
      if (p !== undefined) {
        assertSafeDoubleQuotedShellValue(p, 'path');
      }
    }
  }

  override async refresh(parameters: Partial<PathConfig>, context: RefreshContext<PathConfig>): Promise<Partial<PathConfig> | null> {
    if (Utils.isWindows()) {
      return this.refreshWindows(parameters, parameters.declarationsOnly || context.isStateful);
    }

    // If declarations only, we only look into files to find potential paths
    if (parameters.declarationsOnly || context.isStateful) {
      const pathsResult = new Set<string>();

      for (const path of this.filePaths) {
        if (!(await FileUtils.fileExists(path))) {
          continue;
        }

        const contents = await fs.readFile(path, 'utf8');
        const pathDeclarations = this.findAllPathDeclarations(contents);

        if (parameters.path && pathDeclarations.some((d) => resolvePathWithVariables(untildify(d.path)) === parameters.path)) {
          return parameters;
        }

        if (parameters.paths) {
          pathDeclarations
            .map((d) => d.path)
            .forEach((d) => pathsResult.add(resolvePathWithVariables(untildify(d))));
        }
      }

      if (parameters.path || pathsResult.size === 0) {
        return null;
      }

      return {
        ...parameters,
        paths: [...pathsResult],
      }
    }

    // Otherwise look in path variable to see if it exists
    const $ = getPty();
    const { data: existingPaths } = await $.spawnSafe('echo $PATH')

    if (parameters.path !== undefined && (
      existingPaths.includes(parameters.path)
    )) {
      return parameters;
    }

    // MacOS defines system paths in /etc/paths and inside the /etc/paths.d folders
    // Linux doesn't have this structure, so we skip it on Linux
    const systemPaths: string[] = [];
    if (Utils.isMacOS()) {
      try {
        systemPaths.push(...(await fs.readFile('/etc/paths', 'utf8'))
          .split(/\n/)
          .filter(Boolean));

        const pathsDir = '/etc/paths.d';
        if (await FileUtils.dirExists(pathsDir)) {
          for (const pathFile of await fs.readdir(pathsDir)) {
            systemPaths.push(...(await fs.readFile(path.join(pathsDir, pathFile), 'utf8'))
              .split(/\n/)
              .filter(Boolean)
            );
          }
        }
      } catch {
        // Ignore errors if /etc/paths doesn't exist
      }
    }

    const userPaths = existingPaths.split(':')
      .filter((p) => !systemPaths.includes(p))

    if (parameters.paths && userPaths.length > 0) {
      return { ...parameters, paths: userPaths };
    }

    return null;
  }

  override async create(plan: CreatePlan<PathConfig>): Promise<void> {
    const { path, paths, prepend } = plan.desiredConfig;

    if (path) {
      return this.addPath(path, prepend);
    }

    if (paths) {
      for (const path of paths) {
        await this.addPath(path, prepend);
      }

    }
  }

  override async modify(pc: ParameterChange<PathConfig>, plan: ModifyPlan<PathConfig>): Promise<void> {
    if (pc.name !== 'paths') {
      return;
    }
    
    const pathsToAdd = pc.newValue.filter((p: string) => !pc.previousValue.includes(p));
    const pathsToRemove = pc.previousValue.filter((p: string) => !pc.newValue.includes(p));

    for (const path of pathsToAdd) {
      await this.addPath(path, plan.desiredConfig.prepend)
    }
      
    for (const value of pathsToRemove) {
      await this.removePath(value);
    }
  }

  async destroy(plan: DestroyPlan<PathConfig>): Promise<void> {
    if (plan.currentConfig.path) {
      return this.removePath(plan.currentConfig.path);
    }

    if (plan.currentConfig.paths) {
      const { paths } = plan.currentConfig;
      for (const value of paths) {
        await this.removePath(value);
      }
    }
  }

  /**
   * Windows: the user's Path in the registry holds the directories this resource adds (declarations). Without
   * declarationsOnly, the whole Path of a new process counts (the machine's entries too).
   */
  private async refreshWindows(parameters: Partial<PathConfig>, declarationsOnly?: boolean): Promise<Partial<PathConfig> | null> {
    let pathValue: string;
    if (declarationsOnly) {
      pathValue = await readUserPath();
    } else {
      const { data } = await getPty().spawnSafe('$env:Path');
      pathValue = data.replaceAll(/\r?\n/g, '');
    }

    const desired = parameters.path ? [parameters.path] : (parameters.paths ?? []);
    const entries = windowsPathEntries(pathValue, desired);

    if (parameters.path !== undefined) {
      return entries.includes(parameters.path) ? parameters : null;
    }

    return parameters.paths && entries.length > 0 ? { ...parameters, paths: entries } : null;
  }

  private async addPath(path: string, prepend = false): Promise<void> {
    if (Utils.isWindows()) {
      // The user's Path in HKCU\Environment, with the same prepend as the rc file line
      await FileUtils.addPathToShellRc(path, prepend);
      return;
    }

    // Validated again here: older @codifycli/plugin-core versions do not quote or validate the path
    assertSafeDoubleQuotedShellValue(path, 'path');
    await FileUtils.addPathToShellRc(path, prepend);
  }
  
  private async removePath(pathValue: string): Promise<void> {
    if (Utils.isWindows()) {
      // The entry as it is stored (maybe %USERPROFILE%\bin for C:\Users\me\bin)
      const stored = storedEntriesFor(await readUserPath(), pathValue);
      if (stored.length === 0) {
        throw new Error(`${pathValue} isn't in your user Path. It may come from the system Path, which Codify doesn't change: remove it there and re-run Codify.`);
      }

      for (const entry of stored) {
        await FileUtils.removeFromUserPath(entry);
      }

      return;
    }

    const foundPaths = await this.findPath(pathValue);
    if (foundPaths.length === 0) {
      throw new Error(`Could not find path declaration: ${pathValue}. Please manually remove the path and then re-run Codify`);
    }

    for (const foundPath of foundPaths) {
      Utils.log(`Removing path: ${pathValue} from ${foundPath.file}`)
      await FileUtils.removeFromFile(foundPath.file, foundPath.pathDeclaration.declaration);
    }
  }

  private async findPath(pathToFind: string): Promise<Array<{ file: string; pathDeclaration: PathDeclaration }>> {
    const result = [];

    for (const filePath of this.filePaths) {
      if (!(await FileUtils.fileExists(filePath))) {
        continue;
      }

      const contents = await fs.readFile(filePath, 'utf8');
      const pathDeclarations = this.findAllPathDeclarations(contents);

      const foundDeclarations = pathDeclarations.filter((d) => d.path === pathToFind);
      result.push(...foundDeclarations.map((d) => ({ pathDeclaration: d, file: filePath })));
    }

    return result;
  }

  findAllPathDeclarations(contents: string): PathDeclaration[] {
    const results = [];
    const pathDeclarations = contents.matchAll(this.PATH_DECLARATION_REGEX);

    for (const declaration of pathDeclarations) {
      const trimmedDeclaration = declaration[0];
      // Extract the value portion after the = or ( and strip surrounding quotes/parens
      const valueMatch = trimmedDeclaration.match(/(?:export PATH=|path\+=\(|path=\()(["']?)(.+?)\1(?:[\n;)"]|$)/s);
      if (!valueMatch) {
        continue;
      }
      const value = valueMatch[2];
      const paths = this.splitPathValue(value);

      for (const p of paths) {
        if (!p || p.trim() === '' || p === '$PATH') {
          continue;
        }

        results.push({
          declaration: trimmedDeclaration.trim(),
          path: p,
        });
      }
    }

    return results;
  }

  // Split a PATH value by ':' but treat ':' inside ${...} as literal
  private splitPathValue(value: string): string[] {
    const segments: string[] = [];
    let current = '';
    let depth = 0;

    for (let i = 0; i < value.length; i++) {
      const ch = value[i];
      if (ch === '$' && value[i + 1] === '{') {
        // Skip the '$', let the '{' handler increment depth
        current += ch;
      } else if (ch === '{') {
        depth++;
        current += ch;
      } else if (ch === '}' && depth > 0) {
        depth--;
        current += ch;
      } else if (ch === ':' && depth === 0) {
        segments.push(current);
        current = '';
      } else {
        current += ch;
      }
    }

    if (current) {
      segments.push(current);
    }

    return segments;
  }

}

interface PathDeclaration {
  // The entire declaration. Ex for: export PATH="$PYENV_ROOT/bin:$PATH", it's export PATH="$PYENV_ROOT/bin:$PATH"
  declaration: string;
  // The path being added. Ex for: export PATH="$PYENV_ROOT/bin:$PATH", it's $PYENV_ROOT/bin
  path: string;
}
