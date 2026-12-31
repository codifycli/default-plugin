import { PluginProcess } from '@codifycli/plugin-test/dist/plugin-process';
import { ResourceConfig } from '@codifycli/schemas';
import { expect } from 'vitest';

/**
 * Destroys a resource that is destroyed item by item (destroy mode itemsOnly, like winget and nerd-fonts): its destroy
 * plan is a modify that removes the items, which PluginTester.uninstall (it expects a destroy) refuses
 */
export async function removeItems(pluginPath: string, config: ResourceConfig, parameter: string): Promise<void> {
  const { type, ...state } = config;
  const plugin = new PluginProcess(pluginPath);
  try {
    await plugin.initialize();
    const plan = await plugin.plan({ core: { type }, desired: undefined, isStateful: true, state });
    expect(plan.parameters).toContainEqual(expect.objectContaining({ name: parameter, operation: 'remove' }));
    await plugin.apply({ planId: plan.planId });
  } finally {
    plugin.kill();
  }
}
