import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';

// Needs hardware virtualization (/dev/kvm): GitHub's Linux runners have it, VMs without nested virtualization don't
const hasKvm = fs.existsSync('/dev/kvm');
const image = os.arch() === 'arm64'
  ? 'https://cloud.debian.org/images/cloud/bookworm/latest/debian-12-genericcloud-arm64.qcow2'
  : 'https://cloud.debian.org/images/cloud/bookworm/latest/debian-12-genericcloud-amd64.qcow2';
const virsh = (args: string) => testSpawn(`virsh -r -c qemu:///system ${args}`);

describe('libvirt tests', { skip: !Utils.isLinux() }, async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can install libvirt and virt-manager', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'libvirt', virtManager: false },
    ], {
      validateApply: async () => {
        expect(await testSpawn('command -v virsh && command -v virt-install')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('command -v virt-manager')).toMatchObject({ status: SpawnStatus.ERROR });
        expect((await testSpawn('getent group libvirt')).data).toContain(Utils.getUser());
        expect((await virsh('net-info default')).data).toMatch(/Autostart:\s+yes/);
      },
      testModify: {
        modifiedConfigs: [{ type: 'libvirt', virtManager: true }],
        validateModify: async () => {
          expect(await testSpawn('command -v virt-manager')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('command -v virt-install')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  it.skipIf(!hasKvm)('Can create, change, start and delete a VM from a cloud image', { timeout: 1_200_000 }, async () => {
    const vm = {
      type: 'libvirt-vm',
      vmName: 'codify-test-vm',
      image,
      osVariant: 'debian12',
      memory: 1024,
      cpus: 1,
      diskSize: 4,
      cloudInit: { packages: ['htop'] },
      running: false,
    };
    const changedVm = { ...vm, memory: 1536, cpus: 2, diskSize: 6, running: true, autostart: true };

    let failed = false;
    try {
      // Uninstalled below: the VM has to go before libvirt
      await PluginTester.fullTest(pluginPath, [{ type: 'libvirt' }, vm], {
        skipUninstall: true,
        validateApply: async () => {
          expect((await virsh('domstate codify-test-vm')).data.trim()).toBe('shut off');
          expect((await virsh('dumpxml --inactive codify-test-vm')).data).toContain("<memory unit='KiB'>1048576</memory>");
          expect(await testSpawn('test -f /var/lib/libvirt/images/codify-test-vm.qcow2')).toMatchObject({ status: SpawnStatus.SUCCESS });
          expect(await testSpawn('test -f /var/lib/libvirt/images/codify-test-vm-cloud-init.iso')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
        testModify: {
          // Only the VM changes: an unchanged libvirt would plan as a noop, which the modify phase rejects
          modifiedConfigs: [changedVm],
          validateModify: async () => {
            expect((await virsh('domstate codify-test-vm')).data.trim()).toBe('running');
            const xml = (await virsh('dumpxml --inactive codify-test-vm')).data;
            expect(xml).toContain("<memory unit='KiB'>1572864</memory>");
            expect(xml).toMatch(/<vcpu[^>]*>2<\/vcpu>/);
            expect((await virsh('domblkinfo codify-test-vm vda')).data).toMatch(/Capacity:\s+6442450944/);
            expect((await virsh('dominfo codify-test-vm')).data).toMatch(/Autostart:\s+enable/);
          },
        },
      });
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      await PluginTester.uninstall(pluginPath, [changedVm], failed ? undefined : {
        validateDestroy: async () => {
          expect(await virsh('domstate codify-test-vm')).toMatchObject({ status: SpawnStatus.ERROR });
          expect(await testSpawn('test -e /var/lib/libvirt/images/codify-test-vm.qcow2')).toMatchObject({ status: SpawnStatus.ERROR });
          expect(await testSpawn('test -e /var/lib/libvirt/images/codify-test-vm-cloud-init.iso')).toMatchObject({ status: SpawnStatus.ERROR });
        },
      });
      await PluginTester.uninstall(pluginPath, [{ type: 'libvirt' }]);
    }
  });
});
