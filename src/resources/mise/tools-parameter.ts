import { ArrayStatefulParameter, getPty, Plan, SpawnStatus } from '@codifycli/plugin-core';

import { escapeSingleQuoted } from '../../utils/shell-escape.js';
import { MiseConfig } from './mise.js';
import { parseGlobalTools, parseToolSpec, versionsOfTool } from './mise-utils.js';

// MISE_YES answers mise's confirmation prompts, so an apply never waits for input
const MISE_ENV = { MISE_YES: '1' };

const quote = (value: string) => `'${escapeSingleQuoted(value)}'`;

/**
 * The [tools] section of the global mise config (~/.config/mise/config.toml), managed with `mise use -g` and
 * `mise unuse -g`. Items are written like the mise CLI takes them: node@lts, python@3.12, npm:prettier@3.
 */
export class MiseToolsParameter extends ArrayStatefulParameter<MiseConfig, string> {
  override async refresh(): Promise<null | string[]> {
    const $ = getPty();

    const { data, status } = await $.spawnSafe('mise ls --global --json', { interactive: true });
    if (status === SpawnStatus.ERROR) {
      return null;
    }

    return parseGlobalTools(data);
  }

  // `mise use -g node@22` replaces every version of node in the config. Pass all the versions listed for the tool so
  // a tool listed twice (python@3.12 and python@3.11) keeps both.
  override async addItem(item: string, plan: Plan<MiseConfig>): Promise<void> {
    const parsed = parseToolSpec(item);
    if (!parsed) {
      throw new Error(`Invalid mise tool "${item}". Write it as tool@version, e.g. node@lts.`);
    }

    const desired = plan.desiredConfig?.tools ?? [];
    const specs = versionsOfTool(desired, parsed.tool);
    if (!specs.includes(item)) {
      specs.push(item);
    }

    const $ = getPty();
    await $.spawn(`mise use --global ${specs.map(quote).join(' ')}`, { env: MISE_ENV, interactive: true });
  }

  // Adds run before removes, so changing node@20 to node@22 has already replaced node@20 in the config by now.
  // `mise unuse` only removes the exact request it is given and prunes the install when nothing else needs it.
  override async removeItem(item: string, plan: Plan<MiseConfig>): Promise<void> {
    const $ = getPty();

    const { status } = await $.spawnSafe(`mise unuse --global ${quote(item)}`, { env: MISE_ENV, interactive: true });
    if (status === SpawnStatus.SUCCESS) {
      return;
    }

    // mise before 2024.11 has no `unuse`. `use --remove` drops every version of the tool, so only use it when none of
    // them is still wanted.
    const parsed = parseToolSpec(item);
    const desired = plan.desiredConfig?.tools ?? [];
    if (parsed && versionsOfTool(desired, parsed.tool).length === 0) {
      await $.spawn(`mise use --global --remove ${quote(parsed.tool)}`, { env: MISE_ENV, interactive: true });
    }
  }
}
