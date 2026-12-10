import { ArrayStatefulParameter, Plan } from '@codifycli/plugin-core';

import { listCustomRepos } from './custom-repos-parameter.js';
import type { OhMyZshConfig } from './oh-my-zsh.js';
import { addPlugin, removePlugin } from './zshrc.js';
import { editZshrc, readOhMyZsh } from './zshrc-file.js';

/**
 * The plugins turned on in plugins=(...) of ~/.zshrc. Custom plugins are on that line too, but they belong to
 * customPlugins (which turns them on), so they are left out here unless the config also lists them in plugins.
 */
export class OhMyZshPluginsParameter extends ArrayStatefulParameter<OhMyZshConfig, string> {
  async refresh(desired: null | string[], config: Partial<OhMyZshConfig>): Promise<null | string[]> {
    const { custom, lines } = await readOhMyZsh();
    const enabled = lines.plugins ?? [];

    // On import there is no config: the cloned custom plugins will be imported under customPlugins
    const customNames = config.customPlugins
      ? config.customPlugins.map((p) => p.name)
      : (await listCustomRepos(custom, 'plugins')).map((p) => p.name);

    return enabled.filter((p) => !customNames.includes(p) || desired?.includes(p));
  }

  async addItem(item: string, plan: Plan<OhMyZshConfig>): Promise<void> {
    // Before the custom plugins, which stay at the end (zsh-syntax-highlighting must load last)
    const customNames = (plan.desiredConfig?.customPlugins ?? []).map((p) => p.name);
    await editZshrc((content) => addPlugin(content, item, customNames));
  }

  async removeItem(item: string): Promise<void> {
    await editZshrc((content) => removePlugin(content, item));
  }
}
