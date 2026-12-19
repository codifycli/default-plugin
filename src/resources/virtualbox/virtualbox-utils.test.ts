import { describe, expect, it } from 'vitest';

import { aptSourceLine, debianCodename, hasExtensionPack, isRunningState, linuxPackageName, macDmgName, parseCapacityMiB, parseDetectedOsType, parseMachineReadable, parseSshPort, parseVersion, parseVmList, primaryDisk, sshRule, storageLayout, archHostModulePackages } from './virtualbox-utils.js';

// Output of VBoxManage 7.2.22
const SHOWVMINFO = `name="test1"
platformArchitecture="x86"
ostype="Ubuntu (64-bit)"
CfgFile="/home/dev/VirtualBox VMs/test1/test1.vbox"
memory=2048
firmware="BIOS"
cpus=2
VMState="poweroff"
"IDE-1-0"="/home/dev/Downloads/ubuntu.iso"
"SATA-0-0"="/home/dev/VirtualBox VMs/test1/test1.vdi"
"SATA-ImageUUID-0-0"="b309d5ac-243b-4048-a071-6dc41def0e62"
"SATA-1-0"="emptydrive"
nic1="nat"
Forwarding(0)="web,tcp,,8080,,80"
Forwarding(1)="codify-ssh,tcp,127.0.0.1,2222,,22"
description="a \\"quoted\\" note"
`;

describe('VirtualBox utils', () => {
  it('reads versions', () => {
    expect(parseVersion('7.2.22r175245\n')).toBe('7.2.22');
    expect(parseVersion('7.2.22')).toBe('7.2.22');
    expect(parseVersion('WARNING: The vboxdrv kernel module is not loaded.')).toBeUndefined();
  });

  it('names the Linux packages after the minor version', () => {
    expect(linuxPackageName('7.2.22', 'debian')).toBe('virtualbox-7.2');
    expect(linuxPackageName('7.2.22', 'rpm')).toBe('VirtualBox-7.2');
  });

  it('uses Ubuntu\'s codename on its derivatives', () => {
    expect(debianCodename('NAME="Linux Mint"\nVERSION_CODENAME=zara\nUBUNTU_CODENAME=noble\n')).toBe('noble');
    expect(debianCodename('ID=debian\nVERSION_CODENAME=trixie\n')).toBe('trixie');
    expect(debianCodename('ID=debian\n')).toBeUndefined();
    expect(aptSourceLine('noble')).toBe('deb [arch=amd64 signed-by=/etc/apt/keyrings/oracle-virtualbox-2016.asc] https://download.virtualbox.org/virtualbox/debian noble contrib');
  });

  it('finds the macOS installer for the Mac\'s CPU', () => {
    const listing = '<a href="VirtualBox-7.2.22-175245-OSX.dmg">x</a> <a href="VirtualBox-7.2.22-175245-macOSArm64.dmg">y</a>';
    expect(macDmgName(listing, '7.2.22', true)).toBe('VirtualBox-7.2.22-175245-macOSArm64.dmg');
    expect(macDmgName(listing, '7.2.22', false)).toBe('VirtualBox-7.2.22-175245-OSX.dmg');
    expect(macDmgName(listing, '7.2.2', false)).toBeUndefined();
  });

  it('knows when the extension pack is installed', () => {
    expect(hasExtensionPack('Extension Packs: 0\n')).toBe(false);
    expect(hasExtensionPack('Extension Packs: 1\nPack no. 0:   Oracle VirtualBox Extension Pack\nVersion:      7.2.22\n')).toBe(true);
    expect(hasExtensionPack('Extension Packs: 1\nPack no. 0:   Oracle VM VirtualBox Extension Pack\n')).toBe(true);
  });

  it('parses showvminfo --machinereadable', () => {
    const info = parseMachineReadable(SHOWVMINFO);
    expect(info.memory).toBe('2048');
    expect(info.VMState).toBe('poweroff');
    expect(info['SATA-0-0']).toBe('/home/dev/VirtualBox VMs/test1/test1.vdi');
    expect(info.description).toBe('a "quoted" note');
    expect(primaryDisk(info)).toBe('/home/dev/VirtualBox VMs/test1/test1.vdi');
    expect(parseSshPort(info)).toBe(2222);
    expect(parseSshPort(parseMachineReadable('Forwarding(0)="web,tcp,,8080,,80"'))).toBeUndefined();
    expect(primaryDisk(parseMachineReadable('"SATA-0-0"="none"\n"IDE-1-0"="/x/os.iso"'))).toBeUndefined();
  });

  it('builds the SSH rule it reads back', () => {
    expect(sshRule(2222)).toBe('codify-ssh,tcp,127.0.0.1,2222,,22');
    expect(parseSshPort({ 'Forwarding(0)': sshRule(2200) })).toBe(2200);
  });

  it('parses the VM list and states', () => {
    expect(parseVmList('"Ubuntu" {aead9f0b-4ac8-4166-9ccb-23bba9f712f0}\n"Team dev box" {4eea3299-a753-4a9a-9503-ea947ab46f4e}\n')).toEqual(['Ubuntu', 'Team dev box']);
    expect(parseVmList('')).toEqual([]);
    expect(isRunningState('running')).toBe(true);
    expect(isRunningState('poweroff')).toBe(false);
    expect(isRunningState('saved')).toBe(false);
    expect(isRunningState(undefined)).toBe(false);
  });

  it('reads the disk capacity and the detected OS', () => {
    expect(parseCapacityMiB('Location:       /x/test1.vdi\nCapacity:       6144 MBytes\n')).toBe(6144);
    expect(parseCapacityMiB('')).toBeUndefined();
    expect(parseDetectedOsType('OSTypeId="Ubuntu_64"\nOSVersion="24.04"\n')).toBe('Ubuntu_64');
    expect(parseDetectedOsType('OSTypeId="Other"\n')).toBeUndefined();
  });

  it('puts the disk and DVD drive on the controllers createvm --default adds', () => {
    expect(storageLayout(false)).toEqual({
      disk: { controller: 'SATA', port: 0, device: 0 },
      dvd: { controller: 'IDE', port: 1, device: 0 },
    });
    expect(storageLayout(true).disk.controller).toBe('VirtioSCSI');
  });

  it('picks the kernel module packages of the running Arch kernel', () => {
    expect(archHostModulePackages('linux\n')).toEqual(['virtualbox-host-modules-arch']);
    expect(archHostModulePackages('linux-lts')).toEqual(['virtualbox-host-dkms', 'linux-lts-headers']);
    expect(archHostModulePackages('linux66')).toEqual(['virtualbox-host-dkms', 'linux66-headers']);
    expect(archHostModulePackages('linux-cachyos')).toEqual(['virtualbox-host-dkms', 'linux-cachyos-headers']);
    expect(archHostModulePackages(undefined)).toEqual(['virtualbox-host-dkms', 'linux-headers']);
  });
});
