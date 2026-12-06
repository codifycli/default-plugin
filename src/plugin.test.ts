import { Plugin } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { createResources } from './plugin-resources.js';

describe('Plugin', () => {
  // The settings are only checked when the plugin starts (ex: a conditional required needs refreshInput)
  it('initializes with every resource', async () => {
    const plugin = Plugin.create('default', createResources());
    const { resourceDefinitions } = await plugin.initialize({} as never);
    expect(resourceDefinitions.length).toBe(createResources().length);
  });
});
