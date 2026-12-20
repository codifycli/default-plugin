import { describe, it, expect } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import * as fs from 'node:fs';
import * as os from 'node:os';
import { SpawnStatus } from '@codifycli/plugin-core';

const pluginPath = path.resolve('./src/index.ts');

describe('Rust tests', async () => {
  it('Can install and uninstall Rust via rustup', { timeout: 600000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'rust' }], {
      validateApply: async () => {
        expect(await testSpawn('rustup --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('rustc --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('cargo --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      validateDestroy: async () => {
        expect(await testSpawn('rustup --version')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  it('Can pin the toolchain of a project folder', { timeout: 900000 }, async () => {
    // The folder doesn't exist yet when the override is set: a template clones the project later in the same apply
    const project = path.join(os.tmpdir(), `codify-rust-override-${Date.now()}`);

    await PluginTester.fullTest(
      pluginPath,
      [{ type: 'rust', toolchainOverrides: [{ directory: project, toolchain: '1.99.1' }] }],
      {
        validateApply: async () => {
          fs.mkdirSync(project, { recursive: true });
          expect((await testSpawn('rustc --version', { cwd: project })).data).toContain('rustc 1.99.1');
          // Everywhere else the default toolchain stays
          expect((await testSpawn('rustc --version', { cwd: os.homedir() })).data).not.toContain('rustc 1.99.1');
        },
        testModify: {
          modifiedConfigs: [{ type: 'rust', toolchainOverrides: [{ directory: project, toolchain: '1.98.0' }] }],
          validateModify: async () => {
            expect((await testSpawn('rustc --version', { cwd: project })).data).toContain('rustc 1.98.0');
          },
        },
        validateDestroy: async () => {
          expect(await testSpawn('rustup --version')).toMatchObject({ status: SpawnStatus.ERROR });
          fs.rmSync(project, { recursive: true, force: true });
        },
      }
    );
  });

  it('Can install Rust with cargo packages', { timeout: 900000 }, async () => {
    await PluginTester.fullTest(
      pluginPath,
      [{ type: 'rust', cargoPackages: ['ripgrep'] }],
      {
        validateApply: async () => {
          expect(await testSpawn('rustup --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
          expect(await testSpawn('rg --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
        testModify: {
          modifiedConfigs: [{ type: 'rust', cargoPackages: ['ripgrep', 'fd-find'] }],
          validateModify: async () => {
            expect(await testSpawn('rg --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
            expect(await testSpawn('fd --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
          },
        },
        validateDestroy: async () => {
          expect(await testSpawn('rustup --version')).toMatchObject({ status: SpawnStatus.ERROR });
        },
      }
    );
  });
});
