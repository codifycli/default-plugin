import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as os from 'node:os';
import * as path from 'node:path';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';

// Oracle builds VirtualBox for x86_64 Linux only. The VM is never started, so this runs without hardware virtualization.
const unsupported = Utils.isLinux() && os.arch() !== 'x64';

describe('VirtualBox tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it.skipIf(unsupported)('Can install VirtualBox, create, change and delete an empty VM', { timeout: 1_200_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'virtualbox' },
      {
        type: 'virtualbox-vm',
        vmName: 'codify-test-vbox',
        memory: 1024,
        cpus: 1,
        diskSize: 4,
        running: false,
      },
    ], {
      validateApply: async () => {
        expect(await testSpawn('VBoxManage --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        const info = (await testSpawn('VBoxManage showvminfo codify-test-vbox --machinereadable')).data;
        expect(info).toContain('memory=1024');
        expect(info).toContain('cpus=1');
        expect(info).toContain('VMState="poweroff"');
      },
      testModify: {
        // Only the VM changes: an unchanged virtualbox would plan as a noop, which the modify phase rejects
        modifiedConfigs: [
          {
            type: 'virtualbox-vm',
            vmName: 'codify-test-vbox',
            memory: 2048,
            cpus: 2,
            diskSize: 6,
            sshPort: 2223,
            running: false,
          },
        ],
        validateModify: async () => {
          const info = (await testSpawn('VBoxManage showvminfo codify-test-vbox --machinereadable')).data;
          expect(info).toContain('memory=2048');
          expect(info).toContain('cpus=2');
          expect(info).toContain('Forwarding(0)="codify-ssh,tcp,127.0.0.1,2223,,22"');

          const disk = /"(?:SATA|VirtioSCSI)-0-0"="([^"]+)"/.exec(info)![1];
          expect((await testSpawn(`VBoxManage showmediuminfo disk "${disk}"`)).data).toMatch(/Capacity:\s+6144 MBytes/);
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('command -v VBoxManage')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
