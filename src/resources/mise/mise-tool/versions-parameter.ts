import { ArrayStatefulParameter, Plan } from '@codifycli/plugin-core';

import { miseUnuse, miseUse, readGlobalSpecs } from '../mise-cli.js';
import { buildToolSpec, parseToolSpec } from '../mise-utils.js';
import { isJavaTool, linkJdk, unlinkJdk } from './java-home.js';
import { MiseToolConfig } from './mise-tool.js';

/** The versions of one tool in the global mise config, as requested (lts, 22), not as resolved. */
export class MiseToolVersionsParameter extends ArrayStatefulParameter<MiseToolConfig, string> {
  override async refresh(_desired: null | string[], config: Partial<MiseToolConfig>): Promise<null | string[]> {
    const versions = (await readGlobalSpecs() ?? [])
      .map((spec) => parseToolSpec(spec))
      .filter((parsed) => parsed?.tool === config.tool)
      .map((parsed) => parsed!.version);

    return versions.length > 0 ? versions : null;
  }

  // `mise use -g` replaces every version of the tool, so write all of them (with the options) in one call
  override async addItem(version: string, plan: Plan<MiseToolConfig>): Promise<void> {
    const { options, tool, versions = [] } = plan.desiredConfig!;
    const all = versions.includes(version) ? versions : [...versions, version];
    await miseUse(all.map((v) => buildToolSpec(tool, v, options)));

    if (isJavaTool(tool)) {
      await linkJdk(version);
    }
  }

  // Adds run before removes: the config no longer has this version, this deletes the install nothing else uses
  override async removeItem(version: string, plan: Plan<MiseToolConfig>): Promise<void> {
    const tool = plan.desiredConfig?.tool ?? plan.currentConfig!.tool;
    const stillWanted = (plan.desiredConfig?.versions ?? []).length > 0;
    await miseUnuse(`${tool}@${version}`, tool, !stillWanted);

    if (isJavaTool(tool)) {
      await unlinkJdk(version);
    }
  }
}
