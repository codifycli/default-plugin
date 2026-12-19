import { ArrayStatefulParameter, Plan } from '@codifycli/plugin-core';

import { miseUnuse, miseUse, readGlobalSpecs } from './mise-cli.js';
import { MiseConfig } from './mise.js';
import { parseToolSpec, versionsOfTool } from './mise-utils.js';

/**
 * The [tools] section of the global mise config (~/.config/mise/config.toml), managed with `mise use -g` and
 * `mise unuse -g`. Items are written like the mise CLI takes them: node@lts, python@3.12, npm:prettier@3.
 */
export class MiseToolsParameter extends ArrayStatefulParameter<MiseConfig, string> {
  override async refresh(): Promise<null | string[]> {
    return readGlobalSpecs();
  }

  // `mise use -g node@22` replaces every version of node in the config. Pass all the versions listed for the tool so
  // a tool listed twice (python@3.12 and python@3.11) keeps both.
  override async addItem(item: string, plan: Plan<MiseConfig>): Promise<void> {
    const parsed = parseToolSpec(item);
    if (!parsed) {
      throw new Error(`Invalid mise tool "${item}". Write it as tool@version, e.g. node@lts.`);
    }

    const specs = versionsOfTool(plan.desiredConfig?.tools ?? [], parsed.tool);
    await miseUse(specs.includes(item) ? specs : [...specs, item]);
  }

  // Adds run before removes, so changing node@20 to node@22 has already replaced node@20 in the config by now and
  // this only deletes the old install.
  override async removeItem(item: string, plan: Plan<MiseConfig>): Promise<void> {
    const parsed = parseToolSpec(item);
    if (!parsed) {
      return;
    }

    const stillWanted = versionsOfTool(plan.desiredConfig?.tools ?? [], parsed.tool).length > 0;
    await miseUnuse(item, parsed.tool, !stillWanted);
  }
}
