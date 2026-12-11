import { getPty, SpawnStatus, Utils } from '@codifycli/plugin-core';
import path from 'node:path';

/** The system connection: the one virt-manager opens by default, VMs run as the libvirt-qemu user */
export const LIBVIRT_URI = 'qemu:///system';
/** libvirt's default storage pool. Disks of libvirt-vm VMs live here as <name>.qcow2 */
export const IMAGES_DIR = '/var/lib/libvirt/images';

export type LinuxLayout = 'arch' | 'debian' | 'rpm';
export type CpuArch = 'arm64' | 'x64';

export function linuxLayout(): LinuxLayout {
  if (Utils.isDebianBased()) {
    return 'debian';
  }

  if (Utils.isRedhatBased()) {
    return 'rpm';
  }

  if (Utils.isArchBased()) {
    return 'arch';
  }

  throw new Error('libvirt can be installed on Debian based (Debian, Ubuntu, Mint), Red Hat based (Fedora, RHEL, Rocky, Alma) and Arch based (Arch, Manjaro, EndeavourOS) systems.');
}

/**
 * Packages for QEMU/KVM, the libvirt daemon, virsh and virt-install. QEMU is installed for the machine's own
 * architecture only (the full qemu-system package pulls in every emulator). xorriso builds the cloud-init seed ISO of
 * libvirt-vm.
 */
export function libvirtPackages(layout: LinuxLayout, arch: CpuArch): string[] {
  if (layout === 'debian') {
    return [
      ...(arch === 'arm64' ? ['qemu-system-arm', 'qemu-efi-aarch64'] : ['qemu-system-x86']),
      'qemu-utils', 'libvirt-daemon-system', 'libvirt-clients', 'virtinst', 'xorriso',
    ];
  }

  // Arch: qemu-base is QEMU for this machine's architecture without a display. dnsmasq is only an optional dependency
  // of libvirt there, but the default NAT network needs it.
  if (layout === 'arch') {
    return [
      ...(arch === 'arm64' ? ['qemu-system-aarch64', 'qemu-img', 'edk2-aarch64'] : ['qemu-base']),
      'libvirt', 'virt-install', 'dnsmasq', 'xorriso',
    ];
  }

  return [
    'qemu-kvm', 'qemu-img', 'libvirt', 'virt-install', 'xorriso',
    ...(arch === 'arm64' ? ['edk2-aarch64'] : []),
  ];
}

/** `virsh` against the system connection. Read only commands use the read only socket, which every user can open. */
export function virshCommand(args: string, options: { readOnly?: boolean } = {}): string {
  return `virsh ${options.readOnly ? '-r ' : ''}-c ${LIBVIRT_URI} ${args}`;
}

/** Runs a read only virsh command as the user (plans can't run commands as root) */
export async function virshRead(args: string) {
  return getPty().spawnSafe(virshCommand(args, { readOnly: true }));
}

/** Runs a virsh command that changes something, as root (the user may not be in the libvirt group yet) */
export async function virshWrite(args: string, options: { safe?: boolean } = {}) {
  const $ = getPty();
  const command = virshCommand(args);
  return options.safe ? $.spawnSafe(command, { requiresRoot: true }) : $.spawn(command, { requiresRoot: true });
}

/** Names of every VM defined on the system connection, from `virsh list --all --name` */
export function parseDomainNames(output: string): string[] {
  return output.split('\n').map((line) => line.trim()).filter(Boolean);
}

export async function listDomains(): Promise<string[]> {
  const { data, status } = await virshRead('list --all --name');
  return status === SpawnStatus.SUCCESS ? parseDomainNames(data) : [];
}

export interface DomainConfig {
  memoryMiB?: number;
  vcpus?: number;
}

const UNIT_TO_KIB: Record<string, number> = {
  b: 1 / 1024, bytes: 1 / 1024, k: 1, kib: 1, kb: 1000 / 1024, m: 1024, mib: 1024, mb: 1_000_000 / 1024,
  g: 1024 * 1024, gib: 1024 * 1024, gb: 1_000_000_000 / 1024,
};

/**
 * Memory and CPUs from the domain's XML (`virsh dumpxml --inactive`: what the VM gets on its next boot). The maximum
 * memory is `<memory>`; Codify keeps `<currentMemory>` equal to it.
 */
export function parseDomainXml(xml: string): DomainConfig {
  const result: DomainConfig = {};

  const memory = /<memory(?:\s+unit=['"](\w+)['"])?\s*>(\d+)<\/memory>/.exec(xml);
  if (memory) {
    const factor = UNIT_TO_KIB[(memory[1] ?? 'KiB').toLowerCase()] ?? 1;
    result.memoryMiB = Math.round((Number(memory[2]) * factor) / 1024);
  }

  const vcpu = /<vcpu\b[^>]*>(\d+)<\/vcpu>/.exec(xml);
  if (vcpu) {
    result.vcpus = Number(vcpu[1]);
  }

  return result;
}

/** `virsh domstate`: "running", "shut off", "paused", ... */
export function isRunningState(state: string): boolean {
  const value = state.trim().toLowerCase();
  return value === 'running' || value === 'paused' || value === 'in shutdown' || value === 'blocked';
}

/** `Autostart: enable` in `virsh dominfo` */
export function parseAutostart(dominfo: string): boolean | undefined {
  const match = /^Autostart:\s*(\w+)/m.exec(dominfo);
  return match ? match[1] === 'enable' : undefined;
}

/** Disk capacity in GiB from `virsh domblkinfo <vm> <disk>` (`Capacity:       21474836480`) */
export function parseCapacityGiB(domblkinfo: string): number | undefined {
  const match = /^Capacity:\s*(\d+)/m.exec(domblkinfo);
  return match ? Math.round(Number(match[1]) / 1024 ** 3) : undefined;
}

/** The disk Codify creates for a VM. Destroy deletes exactly these files, never other files in the pool. */
export function vmDiskPath(name: string): string {
  return path.join(IMAGES_DIR, `${name}.qcow2`);
}

export function vmSeedIsoPath(name: string): string {
  return path.join(IMAGES_DIR, `${name}-cloud-init.iso`);
}

export function isUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

/** The file name a download is saved under: the last part of the URL's path, without the query */
export function fileNameFromUrl(url: string): string {
  const name = path.posix.basename(new URL(url).pathname);
  if (!name || !/^[\w.+-]+$/.test(name)) {
    throw new Error(`Can't tell the file name of ${url}. Download it yourself and give its path instead.`);
  }

  return name;
}

export interface CloudInitOptions {
  hostname: string;
  user: string;
  password?: string;
  sshAuthorizedKeys: string[];
  packages: string[];
}

/**
 * The user-data of the cloud-init seed: a user with sudo, the SSH keys, the password and packages. Values are written
 * as JSON strings, which YAML reads as they are, so nothing in them can change the document's structure.
 */
export function buildUserData(options: CloudInitOptions): string {
  const q = (value: string) => JSON.stringify(value);
  const lines = [
    '#cloud-config',
    `hostname: ${q(options.hostname)}`,
    'users:',
    `  - name: ${q(options.user)}`,
    '    shell: /bin/bash',
    `    sudo: ${q('ALL=(ALL) NOPASSWD:ALL')}`,
  ];

  if (options.password) {
    lines.push('    lock_passwd: false', `    plain_text_passwd: ${q(options.password)}`);
  }

  if (options.sshAuthorizedKeys.length > 0) {
    lines.push('    ssh_authorized_keys:', ...options.sshAuthorizedKeys.map((key) => `      - ${q(key.trim())}`));
  }

  if (options.password) {
    lines.push('ssh_pwauth: true');
  }

  if (options.packages.length > 0) {
    lines.push('package_update: true', 'packages:', ...options.packages.map((p) => `  - ${q(p)}`));
  }

  return lines.join('\n') + '\n';
}

export function buildMetaData(name: string): string {
  return `instance-id: ${JSON.stringify(`${name}-codify`)}\nlocal-hostname: ${JSON.stringify(name)}\n`;
}

export interface DomainDisk {
  device: string;
  source: string;
  target: string;
}

/**
 * Disks of a VM from `virsh domblklist --details`:
 *
 *  Type   Device   Target   Source
 * ------------------------------------------------
 *  file   disk     vda      /var/lib/libvirt/images/dev.qcow2
 *  file   cdrom    sda      -
 */
export function parseDomainDisks(output: string): DomainDisk[] {
  return output.split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter((columns) => columns.length >= 4 && columns[0] !== 'Type' && !columns[0].startsWith('---'))
    .map(([, device, target, ...source]) => ({ device, source: source.join(' '), target }));
}
