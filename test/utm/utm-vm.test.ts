import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';

// The first run asks for permission to control UTM (System Settings > Privacy & Security > Automation): allow it.
// Skipped on CI: nobody can answer that prompt on a GitHub runner (and its VMs can't run Apple Virtualization VMs).
describe('UTM VM tests', { skip: !Utils.isMacOS() || Boolean(process.env.CI) }, async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can create, resize and delete a QEMU Linux VM', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'utm' },
      {
        type: 'utm-vm',
        vmName: 'codify-test-qemu',
        backend: 'qemu',
        memory: 2048,
        cpuCores: 2,
        diskSize: 16,
      },
    ], {
      validateApply: async () => {
        expect(await testSpawn('test -d /Applications/UTM.app')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const status = await testSpawn('utmctl status codify-test-qemu');
        expect(status.status).toBe(SpawnStatus.SUCCESS);
        expect(status.data).toContain('stopped');

        const memory = await testSpawn(`osascript -e 'tell application "UTM" to get memory of (configuration of virtual machine named "codify-test-qemu")'`);
        expect(memory.data.trim()).toBe('2048');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'utm-vm',
          vmName: 'codify-test-qemu',
          backend: 'qemu',
          memory: 4096,
          cpuCores: 3,
          diskSize: 20,
        }],
        validateModify: async () => {
          const memory = await testSpawn(`osascript -e 'tell application "UTM" to get memory of (configuration of virtual machine named "codify-test-qemu")'`);
          expect(memory.data.trim()).toBe('4096');

          const cores = await testSpawn(`osascript -e 'tell application "UTM" to get cpu cores of (configuration of virtual machine named "codify-test-qemu")'`);
          expect(cores.data.trim()).toBe('3');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('utmctl status codify-test-qemu')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  it('Can start and stop an Apple Virtualization VM', { timeout: 600_000, skip: process.arch !== 'arm64' || Boolean(process.env.CI) }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'utm' },
      {
        type: 'utm-vm',
        vmName: 'codify-test-apple',
        memory: 2048,
        diskSize: 16,
        running: true,
      },
    ], {
      validateApply: async () => {
        const status = await testSpawn('utmctl status codify-test-apple');
        expect(status.data).toMatch(/start/);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'utm-vm',
          vmName: 'codify-test-apple',
          memory: 3072,
          diskSize: 16,
          running: false,
        }],
        validateModify: async () => {
          const status = await testSpawn('utmctl status codify-test-apple');
          expect(status.data).toContain('stopped');

          const memory = await testSpawn(`osascript -e 'tell application "UTM" to get memory of (configuration of virtual machine named "codify-test-apple")'`);
          expect(memory.data.trim()).toBe('3072');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('utmctl status codify-test-apple')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  // Downloads and installs macOS (15 GB, 20 to 60 minutes). Run it on purpose with UTM_MACOS_TEST=1.
  // skip goes in the options: it.skipIf() is overridden by the describe's `skip: false`, which vitest merges in.
  it('Can install a macOS VM', { timeout: 7_200_000, skip: !process.env.UTM_MACOS_TEST }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'utm' },
      { type: 'utm-vm', vmName: 'codify-test-macos', guestOs: 'macOS', memory: 8192, diskSize: 80 },
    ], {
      validateApply: async () => {
        expect(await testSpawn('utmctl status codify-test-macos')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      validateDestroy: async () => {
        expect(await testSpawn('utmctl status codify-test-macos')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
  // Needs a Windows installer ISO, which Microsoft doesn't offer at a stable URL: UTM_WINDOWS_ISO=/path/to/Win11_Arm64.iso
  it('Can create a Windows VM with a TPM and the guest tools', { timeout: 1_800_000, skip: !process.env.UTM_WINDOWS_ISO }, async () => {
    const config = (memory: number) => ({
      type: 'utm-vm', vmName: 'codify-test-windows', guestOs: 'windows', iso: process.env.UTM_WINDOWS_ISO, memory, diskSize: 64,
    });
    const get = (property: string) => testSpawn(`osascript -e 'tell application "UTM" to get ${property} of (configuration of virtual machine named "codify-test-windows")'`);

    await PluginTester.fullTest(pluginPath, [{ type: 'utm' }, config(4096)], {
      validateApply: async () => {
        expect((await get('tpm')).data.trim()).toBe('true');
        expect((await get('rtc local time')).data.trim()).toBe('true');
        expect((await get('memory')).data.trim()).toBe('4096');

      },
      testModify: {
        modifiedConfigs: [config(6144)],
        validateModify: async () => {
          expect((await get('memory')).data.trim()).toBe('6144');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('utmctl status codify-test-windows')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
