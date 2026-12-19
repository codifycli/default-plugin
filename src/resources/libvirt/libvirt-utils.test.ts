import { describe, expect, it } from 'vitest';

import { guestHostname } from '../../utils/guest-hostname.js';
import {
  buildMetaData,
  buildUserData,
  fileNameFromUrl,
  isRunningState,
  libvirtPackages,
  parseAutostart,
  parseCapacityGiB,
  parseDomainDisks,
  parseDomainNames,
  parseDomainXml,
  virshCommand,
  vmDiskPath,
} from './libvirt-utils.js';
import { isGroupMember } from './libvirt.js';

describe('libvirt utils', () => {
  it('installs QEMU for the machine\'s architecture only', () => {
    expect(libvirtPackages('debian', 'x64')).toEqual(['qemu-system-x86', 'qemu-utils', 'libvirt-daemon-system', 'libvirt-clients', 'virtinst', 'xorriso']);
    expect(libvirtPackages('debian', 'arm64')).toContain('qemu-efi-aarch64');
    expect(libvirtPackages('debian', 'arm64')).not.toContain('qemu-system-x86');
    expect(libvirtPackages('rpm', 'x64')).toEqual(['qemu-kvm', 'qemu-img', 'libvirt', 'virt-install', 'xorriso']);
    expect(libvirtPackages('rpm', 'arm64')).toContain('edk2-aarch64');
    expect(libvirtPackages('arch', 'x64')).toEqual(['qemu-base', 'libvirt', 'virt-install', 'dnsmasq', 'xorriso']);
    expect(libvirtPackages('arch', 'arm64')).toContain('edk2-aarch64');
  });

  it('uses the read only socket for reads', () => {
    expect(virshCommand('list --all', { readOnly: true })).toBe('virsh -r -c qemu:///system list --all');
    expect(virshCommand('start dev')).toBe('virsh -c qemu:///system start dev');
  });

  it('parses VM names', () => {
    expect(parseDomainNames('ubuntu-dev\nfedora\n\n')).toEqual(['ubuntu-dev', 'fedora']);
    expect(parseDomainNames('\n')).toEqual([]);
  });

  it('reads memory and CPUs from the domain XML', () => {
    const xml = `<domain type='kvm'>
  <name>dev</name>
  <memory unit='KiB'>4194304</memory>
  <currentMemory unit='KiB'>2097152</currentMemory>
  <vcpu placement='static'>4</vcpu>
</domain>`;
    expect(parseDomainXml(xml)).toEqual({ memoryMiB: 4096, vcpus: 4 });
    expect(parseDomainXml("<memory unit='GiB'>2</memory><vcpu>1</vcpu>")).toEqual({ memoryMiB: 2048, vcpus: 1 });
    expect(parseDomainXml('<domain/>')).toEqual({});
  });

  it('knows which states mean the VM runs', () => {
    expect(isRunningState('running\n')).toBe(true);
    expect(isRunningState('paused')).toBe(true);
    expect(isRunningState('shut off')).toBe(false);
    expect(isRunningState('crashed')).toBe(false);
  });

  it('reads autostart and the disk capacity', () => {
    expect(parseAutostart('Id:             -\nName:           dev\nAutostart:      enable\n')).toBe(true);
    expect(parseAutostart('Autostart:      disable')).toBe(false);
    expect(parseAutostart('')).toBeUndefined();
    expect(parseCapacityGiB('Capacity:       21474836480\nAllocation:     1234\n')).toBe(20);
    expect(parseCapacityGiB('nothing')).toBeUndefined();
  });

  it('parses the disks of a VM', () => {
    const output = ` Type   Device   Target   Source
------------------------------------------------
 file   disk     vda      /var/lib/libvirt/images/dev.qcow2
 file   cdrom    sda      /var/lib/libvirt/images/dev-cloud-init.iso
 file   cdrom    sdb      -
`;
    expect(parseDomainDisks(output)).toEqual([
      { device: 'disk', source: '/var/lib/libvirt/images/dev.qcow2', target: 'vda' },
      { device: 'cdrom', source: '/var/lib/libvirt/images/dev-cloud-init.iso', target: 'sda' },
      { device: 'cdrom', source: '-', target: 'sdb' },
    ]);
  });

  it('names files after the VM and the URL', () => {
    expect(vmDiskPath('dev')).toBe('/var/lib/libvirt/images/dev.qcow2');
    expect(fileNameFromUrl('https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-amd64.img?x=1')).toBe('noble-server-cloudimg-amd64.img');
    expect(() => fileNameFromUrl('https://example.com/')).toThrow();
  });

  it('builds cloud-init user-data that values can\'t break', () => {
    const userData = buildUserData({
      hostname: 'dev',
      packages: ['git'],
      password: 'p"w\nroot: true',
      sshAuthorizedKeys: ['ssh-ed25519 AAAA me@laptop\n'],
      user: 'dev',
    });

    expect(userData).toBe(`#cloud-config
hostname: "dev"
users:
  - name: "dev"
    shell: /bin/bash
    sudo: "ALL=(ALL) NOPASSWD:ALL"
    lock_passwd: false
    plain_text_passwd: "p\\"w\\nroot: true"
    ssh_authorized_keys:
      - "ssh-ed25519 AAAA me@laptop"
ssh_pwauth: true
package_update: true
packages:
  - "git"
`);
  });

  it('leaves out what wasn\'t asked for', () => {
    const userData = buildUserData({ hostname: 'dev', packages: [], sshAuthorizedKeys: [], user: 'dev' });
    expect(userData).not.toContain('passwd');
    expect(userData).not.toContain('packages');
    expect(userData).not.toContain('ssh_');
    expect(buildMetaData('dev')).toBe('instance-id: "dev-codify"\nlocal-hostname: "dev"\n');
  });

  it('makes hostnames from VM names', () => {
    expect(guestHostname('Ubuntu Dev_2')).toBe('ubuntu-dev-2');
    expect(guestHostname('--x--')).toBe('x');
    expect(guestHostname('___')).toBe('vm');
  });

  it('reads group members', () => {
    expect(isGroupMember('libvirt:x:120:alice,bob\n', 'bob')).toBe(true);
    expect(isGroupMember('libvirt:x:120:\n', 'bob')).toBe(false);
    expect(isGroupMember('libvirt:x:120:bobby', 'bob')).toBe(false);
  });
});
