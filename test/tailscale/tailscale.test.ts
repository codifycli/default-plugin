import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('tailscale resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  // Signing in needs a Tailscale account, so connect is false. Settings work while signed out.
  it.skipIf(!TestUtils.isLinux())('Installs Tailscale on Linux, changes its settings and uninstalls it', { timeout: 600000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'tailscale',
      connect: false,
      hostname: 'codify-test',
      acceptRoutes: true,
      operator: true,
    }], {
      validateApply: async () => {
        expect(await testSpawn('systemctl is-active tailscaled')).toMatchObject({ status: SpawnStatus.SUCCESS });

        // operator lets the user talk to tailscaled without sudo
        const prefs = await testSpawn('tailscale debug prefs');
        expect(prefs.status).toBe(SpawnStatus.SUCCESS);
        expect(prefs.data).toMatch(/"Hostname":\s*"codify-test"/);
        expect(prefs.data).toMatch(/"RouteAll":\s*true/);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'tailscale',
          connect: false,
          hostname: 'codify-test-2',
          acceptRoutes: false,
          operator: true,
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          const prefs = await testSpawn('tailscale debug prefs');
          expect(prefs.data).toMatch(/"Hostname":\s*"codify-test-2"/);
          expect(prefs.data).toMatch(/"RouteAll":\s*false/);
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('which tailscale')).toMatchObject({ status: SpawnStatus.ERROR });
        await expect(fs.access('/etc/apt/sources.list.d/tailscale.list')).rejects.toThrow();
      },
    });
  });

  // The app's network extension needs a click in System Settings, so on macOS only the install is tested
  it.skipIf(!TestUtils.isMacOS())('Installs the Tailscale app on macOS and uninstalls it', { timeout: 600000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'tailscale',
      connect: false,
    }], {
      validateApply: async () => {
        await expect(fs.access('/Applications/Tailscale.app/Contents/MacOS/Tailscale')).resolves.toBeUndefined();
      },
      validateDestroy: async () => {
        await expect(fs.access('/Applications/Tailscale.app')).rejects.toThrow();
      },
    });
  });
});
