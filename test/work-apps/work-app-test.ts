import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/plugin-core';
import { expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

import { TestUtils } from '../test-utils.js';

export interface AppUnderTest {
  type: string;
  /** The command the Linux package puts on PATH */
  command: string;
  /** The app bundle on macOS */
  app: string;
  /** The names the Linux packages install as */
  debPackage: string;
  rpmPackage: string;
}

async function appExists(app: string): Promise<boolean> {
  for (const dir of ['/Applications', path.join(os.homedir(), 'Applications')]) {
    try {
      await fs.access(path.join(dir, app));
      return true;
    } catch {
      // Not here
    }
  }

  return false;
}

export async function isInstalled(app: AppUnderTest): Promise<boolean> {
  if (TestUtils.isMacOS()) {
    return appExists(app.app);
  }

  const { data, status } = await testSpawn(`command -v ${app.command}`);
  return status === SpawnStatus.SUCCESS && data.trim().length > 0;
}

/** Installs the app, then destroys it. The vendors only build Linux packages for x86_64. */
export function testWorkApp(app: AppUnderTest): void {
  const pluginPath = path.resolve('./src/index.ts');
  const skip = TestUtils.isLinux() && os.arch() !== 'x64';

  it(`Installs and uninstalls ${app.type}`, { skip, timeout: 900_000 }, async (ctx) => {
    if (await isInstalled(app)) {
      // The test would remove it
      console.warn(`Skipping: ${app.type} is already installed on this machine`);
      ctx.skip();
    }

    await PluginTester.fullTest(pluginPath, [{ type: app.type }], {
      validateApply: async () => {
        expect(await isInstalled(app)).toBe(true);
        if (TestUtils.isLinux()) {
          const query = (await testSpawn('command -v dpkg-query')).status === SpawnStatus.SUCCESS
            ? `dpkg-query -W ${app.debPackage}`
            : `rpm -q ${app.rpmPackage}`;
          expect((await testSpawn(query)).status).toBe(SpawnStatus.SUCCESS);
          // apt still updates: a repository the package added doesn't break it
          if ((await testSpawn('command -v apt-get')).status === SpawnStatus.SUCCESS) {
            expect((await testSpawn('apt-get update', { requiresRoot: true })).status).toBe(SpawnStatus.SUCCESS);
          }
        }
      },
      validateDestroy: async () => {
        expect(await isInstalled(app)).toBe(false);
      },
    });
  });
}
