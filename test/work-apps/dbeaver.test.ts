import { PluginTester } from '@codifycli/plugin-test';
import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

import { TestUtils } from '../test-utils.js';
import { AppUnderTest, isInstalled } from './work-app-test.js';

const app: AppUnderTest = { type: 'dbeaver', app: 'DBeaver.app', command: 'dbeaver-ce', debPackage: 'dbeaver-ce', rpmPackage: 'dbeaver-ce' };

function dataSources(): string {
  const data = TestUtils.isMacOS()
    ? path.join(os.homedir(), 'Library', 'DBeaverData')
    : path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'DBeaverData');
  return path.join(data, 'workspace6', 'General', '.dbeaver', 'data-sources.json');
}

async function connections(): Promise<any[]> {
  try {
    return Object.values(JSON.parse(await fs.readFile(dataSources(), 'utf8')).connections ?? {});
  } catch {
    return [];
  }
}

describe('dbeaver resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const skip = TestUtils.isLinux() && os.arch() !== 'x64';

  it('Installs DBeaver, adds connections and uninstalls it', { skip, timeout: 900_000 }, async (ctx) => {
    if (await isInstalled(app)) {
      console.warn('Skipping: dbeaver is already installed on this machine');
      ctx.skip();
    }

    await PluginTester.fullTest(pluginPath, [{
      type: 'dbeaver',
      connections: [{ name: 'Codify test', type: 'postgresql', database: 'postgres' }],
    }], {
      validateApply: async () => {
        expect(await isInstalled(app)).toBe(true);
        const current = await connections();
        expect(current).toContainEqual(expect.objectContaining({
          name: 'Codify test',
          provider: 'postgresql',
          driver: 'postgres-jdbc',
          configuration: expect.objectContaining({ port: '5432', url: 'jdbc:postgresql://localhost:5432/postgres' }),
        }));
      },
      testModify: {
        modifiedConfigs: [{
          type: 'dbeaver',
          connections: [
            { name: 'Codify test', type: 'postgresql', database: 'postgres', port: 5433 },
            { name: 'Codify MySQL', type: 'mysql' },
          ],
        }],
        validateModify: async () => {
          const current = await connections();
          const test = current.filter((c) => c.name === 'Codify test');
          expect(test).toHaveLength(1);
          expect(test[0].configuration.port).toBe('5433');
          expect(current).toContainEqual(expect.objectContaining({ name: 'Codify MySQL', driver: 'mysql8' }));
        },
      },
      validateDestroy: async () => {
        expect(await isInstalled(app)).toBe(false);
        expect((await connections()).filter((c) => c.name.startsWith('Codify'))).toEqual([]);
      },
    });

    await fs.rm(dataSources(), { force: true });
  });
});
