import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/plugin-core';
import { expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

import { TestUtils } from '../test-utils.js';

interface BrowserUnderTest {
  type: string;
  /** Commands on Linux, any of which means the browser is installed */
  commands: string[];
  /** The app bundle on macOS */
  app: string;
  /** The vendor only builds for x86_64 Linux */
  linuxX64Only?: boolean;
}

async function installedCommand(commands: string[]): Promise<string | undefined> {
  for (const command of commands) {
    const { data, status } = await testSpawn(`command -v ${command}`);
    if (status === SpawnStatus.SUCCESS && data.trim()) {
      return data.trim();
    }
  }

  return undefined;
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

async function isInstalled(browser: BrowserUnderTest): Promise<boolean> {
  return TestUtils.isMacOS() ? appExists(browser.app) : (await installedCommand(browser.commands)) !== undefined;
}

/** Installs the browser, then destroys it. Skipped where it is already installed (GitHub's runners ship several). */
export function testBrowser(browser: BrowserUnderTest): void {
  const pluginPath = path.resolve('./src/index.ts');
  const skip = Boolean(browser.linuxX64Only && TestUtils.isLinux() && os.arch() !== 'x64');

  it(`Installs and uninstalls ${browser.type}`, { skip, timeout: 900_000 }, async (ctx) => {
    if (await isInstalled(browser)) {
      // The test would remove it
      console.warn(`Skipping: ${browser.type} is already installed on this machine`);
      ctx.skip();
    }

    await PluginTester.fullTest(pluginPath, [{ type: browser.type }], {
      validateApply: async () => {
        expect(await isInstalled(browser)).toBe(true);
        if (TestUtils.isLinux()) {
          const command = await installedCommand(browser.commands);
          expect((await testSpawn(`${command} --version`)).status).toBe(SpawnStatus.SUCCESS);
        }
      },
      validateDestroy: async () => {
        expect(await isInstalled(browser)).toBe(false);
        if (TestUtils.isLinux()) {
          // Codify's list of unpacked files (Arch) is gone with the browser
          const manifests = await fs.readdir('/var/lib/codify/browsers').catch(() => []);
          expect(manifests.filter((f) => f.startsWith(browser.type.replace(/-browser$/, '')))).toEqual([]);
        }
      },
    });
  });
}
