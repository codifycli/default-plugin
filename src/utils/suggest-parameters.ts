import { ParameterSetting, Resource } from '@codifycli/plugin-core';

const PATH_OR_VERSION = new Set(['directory', 'file', 'version']);

/**
 * The top level parameters of a resource that have suggestions from the user's machine: folders and files
 * (`directory` / `file`), versions (installed ones and the keywords) and custom `suggest` hooks. The registry stores
 * them so the dashboard's editor asks the connected CLI for these, even when no completions are stored for them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any resource
export function suggestParameters(resource: Resource<any>): string[] {
  const parameterSettings = (resource.getSettings().parameterSettings ?? {}) as Record<string, ParameterSetting | undefined>;

  return Object.entries(parameterSettings)
    // Nested paths ('envFiles[*].path') aren't asked for: the CLI only answers top level parameters
    .filter(([name]) => /^[\w-]+$/.test(name))
    .filter(([, setting]) => {
      if (!setting) return false;
      // Stateful parameters (version lists, defaults) keep their type and hooks in their own settings
      const own = 'stateful' in setting && setting.stateful ? setting.stateful.getSettings() : undefined;
      return [setting, own].some((s) => s !== undefined && (
        typeof s.suggest === 'function'
        || PATH_OR_VERSION.has(s.type as string)
        || PATH_OR_VERSION.has((s as { itemType?: string }).itemType as string)
      ));
    })
    .map(([name]) => name)
    .sort();
}
