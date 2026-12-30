import { PluginTester } from '@codifycli/plugin-test';
import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

import { TestUtils } from '../test-utils.js';
import { AppUnderTest, isInstalled } from './work-app-test.js';

const app: AppUnderTest = { type: 'obsidian', app: 'Obsidian.app', command: 'obsidian', debPackage: 'obsidian', rpmPackage: 'obsidian' };

function configFile(): string {
  return TestUtils.isMacOS()
    ? path.join(os.homedir(), 'Library', 'Application Support', 'obsidian', 'obsidian.json')
    : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'obsidian', 'obsidian.json');
}

async function vaults(): Promise<string[]> {
  try {
    const json = JSON.parse(await fs.readFile(configFile(), 'utf8'));
    return Object.values(json.vaults ?? {}).map((v: any) => v.path);
  } catch {
    return [];
  }
}

describe('obsidian resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const skip = TestUtils.isLinux() && os.arch() !== 'x64';
  const notes = path.join(os.homedir(), 'codify-test-notes');
  const journal = path.join(os.homedir(), 'codify-test-journal');

  it('Installs Obsidian, adds vaults and uninstalls it', { skip, timeout: 900_000 }, async (ctx) => {
    if (await isInstalled(app)) {
      console.warn('Skipping: obsidian is already installed on this machine');
      ctx.skip();
    }

    await PluginTester.fullTest(pluginPath, [{ type: 'obsidian', vaults: ['~/codify-test-notes'] }], {
      validateApply: async () => {
        expect(await isInstalled(app)).toBe(true);
        expect(await vaults()).toContain(notes);
        expect((await fs.stat(notes)).isDirectory()).toBe(true);
      },
      testModify: {
        modifiedConfigs: [{ type: 'obsidian', vaults: ['~/codify-test-journal'] }],
        validateModify: async () => {
          const current = await vaults();
          expect(current).toContain(journal);
          expect((await fs.stat(journal)).isDirectory()).toBe(true);
          // Declarative: a vault that isn't in the config any more is left as it is
          expect(current).toContain(notes);
        },
      },
      validateDestroy: async () => {
        expect(await isInstalled(app)).toBe(false);
        expect(await vaults()).not.toContain(journal);
      },
    });

    await fs.rm(configFile(), { force: true });
    await fs.rm(notes, { force: true, recursive: true });
    await fs.rm(journal, { force: true, recursive: true });
  });
});
