import { z } from '@codifycli/plugin-core';
import { ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs';
import path from 'node:path';

import { RESOURCES_DIR } from './resource-declarations.js';

/**
 * How resources are organized in the registry (codifycli.com/resources and the dashboard).
 *
 * - Each resource sets its `category`, `keywords`, `homepage` and `alternatives` in `getSettings()`.
 * - Resources that are used together (asdf, asdf-plugin, asdf-install) live in one folder with a `group.json`. The
 *   group gets its own page at codifycli.com/resources/groups/<id>. A resource is in at most one group.
 *
 * `src/resources/groups.test.ts` checks both. The build writes them to dist/metadata.json and dist/catalog.json.
 */

/** Names shown for each category */
export const CATEGORY_NAMES: Record<ResourceCategory, string> = {
  [ResourceCategory.PACKAGE_MANAGERS]: 'Package managers',
  [ResourceCategory.LANGUAGES_RUNTIMES]: 'Languages & runtimes',
  [ResourceCategory.BUILD_TOOLS]: 'Compilers & build tools',
  [ResourceCategory.EDITORS_IDES]: 'Editors & IDEs',
  [ResourceCategory.AI_TOOLS]: 'AI tools',
  [ResourceCategory.GIT_GITHUB]: 'Git & GitHub',
  [ResourceCategory.SHELL_FILES]: 'Shell & files',
  [ResourceCategory.SSH]: 'SSH',
  [ResourceCategory.CLOUD_INFRASTRUCTURE]: 'Cloud & infrastructure',
  [ResourceCategory.CONTAINERS_VMS]: 'Containers & VMs',
  [ResourceCategory.DATABASES]: 'Databases',
  [ResourceCategory.MOBILE_DEVELOPMENT]: 'Mobile development',
  [ResourceCategory.SYSTEM_DESKTOP]: 'System & desktop',
  [ResourceCategory.PROJECTS_SCRIPTS]: 'Projects & scripts',
  [ResourceCategory.UTILITIES]: 'Utilities',
};

export const groupSchema = z.object({
  id: z.string().regex(/^[a-z-]+$/).describe('Used in the URL: codifycli.com/resources/groups/<id>.'),
  name: z.string().describe('Page title.'),
  homepage: z.string().url().optional().describe('Website of the tool.'),
  description: z.string().describe('First paragraph of the page. Written for someone who has never used the tool.'),
  howItFits: z.string().describe('"How they fit together": what each member does and in which order they are set up.'),
  resources: z.array(z.string()).min(2).describe('Member resource types, in the order they are usually set up.'),
}).strict();

export type ResourceGroup = z.infer<typeof groupSchema> & {
  /** Folder of the group.json, relative to src/resources */
  folder: string;
};

/** Every group.json under src/resources */
export function loadGroups(dir = RESOURCES_DIR): ResourceGroup[] {
  return fs.readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => path.basename(file) === 'group.json')
    .sort()
    .map((file) => {
      const json = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      const result = groupSchema.safeParse(json);
      if (!result.success) {
        throw new Error(`${file} is invalid: ${result.error.message}`);
      }

      return { ...result.data, folder: path.dirname(file) };
    });
}

/**
 * Alternatives are declared on one side (nvm lists fnm) and shown on both: fnm also lists nvm.
 */
export function symmetricAlternatives(declared: Record<string, string[] | undefined>): Record<string, string[]> {
  const result: Record<string, Set<string>> = {};
  for (const [type, alternatives] of Object.entries(declared)) {
    for (const alternative of alternatives ?? []) {
      (result[type] ??= new Set()).add(alternative);
      (result[alternative] ??= new Set()).add(type);
    }
  }

  return Object.fromEntries(Object.entries(result).map(([type, set]) => [type, [...set].sort()]));
}
