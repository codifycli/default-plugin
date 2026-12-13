import { getPty, SpawnStatus } from '@codifycli/plugin-core';

export const DOWNLOAD_BASE = 'https://download.virtualbox.org/virtualbox';
/**
 * Oracle's signing key. The website's copy is the documented one, but it answers 410 Gone to some machines (GitHub's
 * runners), so the copy next to the apt repository is tried after it.
 */
export const KEY_URLS = [
  'https://www.virtualbox.org/download/oracle_vbox_2016.asc',
  `${DOWNLOAD_BASE}/debian/oracle_vbox_2016.asc`,
];
export const APT_KEY_PATH = '/etc/apt/keyrings/oracle-virtualbox-2016.asc';
export const APT_SOURCE_PATH = '/etc/apt/sources.list.d/virtualbox.list';
export const DNF_REPO_PATH = '/etc/yum.repos.d/virtualbox.repo';
/** Name of the NAT port forwarding rule that sshPort manages */
export const SSH_RULE = 'codify-ssh';

/** `7.2.22r175245` (VBoxManage --version) or `7.2.22` (LATEST-STABLE.TXT) → `7.2.22` */
export function parseVersion(output: string): string | undefined {
  return /(\d+\.\d+\.\d+)/.exec(output)?.[1];
}

/** Oracle's Linux packages are named after the minor version: virtualbox-7.2 (deb), VirtualBox-7.2 (rpm) */
export function linuxPackageName(version: string, layout: 'debian' | 'rpm'): string {
  const minor = version.split('.').slice(0, 2).join('.');
  return `${layout === 'debian' ? 'virtualbox' : 'VirtualBox'}-${minor}`;
}

/** The release to use in the apt source: Ubuntu's codename on Ubuntu and its derivatives (Mint), else the distro's */
export function debianCodename(osRelease: string): string | undefined {
  const read = (key: string) => new RegExp(`^${key}="?([\\w-]+)"?$`, 'm').exec(osRelease)?.[1];
  return read('UBUNTU_CODENAME') ?? read('VERSION_CODENAME');
}

export function aptSourceLine(codename: string): string {
  return `deb [arch=amd64 signed-by=${APT_KEY_PATH}] ${DOWNLOAD_BASE}/debian ${codename} contrib`;
}

/** The macOS installer in a release's download folder: VirtualBox-7.2.22-175245-macOSArm64.dmg or ...-OSX.dmg (Intel) */
export function macDmgName(listingHtml: string, version: string, arm: boolean): string | undefined {
  const escaped = version.replaceAll('.', '\\.');
  const pattern = new RegExp(`VirtualBox-${escaped}-\\d+-${arm ? 'macOSArm64' : 'OSX'}\\.dmg`);
  return pattern.exec(listingHtml)?.[0];
}

/** `VBoxManage list extpacks`: whether Oracle's extension pack is installed */
export function hasExtensionPack(output: string): boolean {
  return /^Pack no\.\s*\d+:\s*Oracle (VM )?VirtualBox Extension Pack/m.test(output);
}

/**
 * `VBoxManage showvminfo --machinereadable`: one `key=value` per line. Keys and string values are quoted
 * (`"SATA-0-0"="/path/disk.vdi"`, `VMState="poweroff"`), numbers are not (`memory=2048`).
 */
export function parseMachineReadable(output: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of output.split('\n')) {
    const match = /^("(?:[^"\\]|\\.)*"|[^=]+)=(.*)$/.exec(line.trim());
    if (!match) {
      continue;
    }

    result[unquote(match[1])] = unquote(match[2]);
  }

  return result;
}

function unquote(value: string): string {
  return value.startsWith('"') && value.endsWith('"') && value.length >= 2
    ? value.slice(1, -1).replaceAll('\\"', '"').replaceAll('\\\\', '\\')
    : value;
}

/** `VBoxManage list vms`: `"Ubuntu" {aead9f0b-...}` per line */
export function parseVmList(output: string): string[] {
  return output.split('\n')
    .map((line) => /^"(.*)"\s+\{[\da-f-]+\}$/i.exec(line.trim())?.[1])
    .filter((name): name is string => Boolean(name));
}

/** States in which the VM process runs (`VMState`). poweroff, saved and aborted mean it doesn't. */
export function isRunningState(state: string | undefined): boolean {
  return ['running', 'paused', 'starting', 'stopping', 'restoring', 'saving', 'snapshotting', 'livesnapshotting', 'teleporting']
    .includes(state ?? '');
}

const DISK_EXTENSIONS = /\.(vdi|vmdk|vhd|vhdx|qcow2?|hdd)$/i;

/** The first hard disk attached to the VM: the `<controller>-<port>-<device>` entry whose file is a disk image */
export function primaryDisk(info: Record<string, string>): string | undefined {
  return Object.entries(info)
    .filter(([key, value]) => /^[^-]+-\d+-\d+$/.test(key) && DISK_EXTENSIONS.test(value))
    .map(([, value]) => value)[0];
}

/** Host port of the sshPort rule: `Forwarding(0)="codify-ssh,tcp,127.0.0.1,2222,,22"` */
export function parseSshPort(info: Record<string, string>): number | undefined {
  for (const [key, value] of Object.entries(info)) {
    if (!key.startsWith('Forwarding(')) {
      continue;
    }

    const [name, , , hostPort] = value.split(',');
    if (name === SSH_RULE && hostPort) {
      return Number(hostPort);
    }
  }

  return undefined;
}

export function sshRule(port: number): string {
  return `${SSH_RULE},tcp,127.0.0.1,${port},,22`;
}

/** Capacity in MB from `VBoxManage showmediuminfo disk` (`Capacity:       6144 MBytes`) */
export function parseCapacityMiB(output: string): number | undefined {
  const match = /^Capacity:\s*(\d+)\s*MBytes/m.exec(output);
  return match ? Number(match[1]) : undefined;
}

/** The OS type VirtualBox detected in an installer ISO (`VBoxManage unattended detect --machine-readable`) */
export function parseDetectedOsType(output: string): string | undefined {
  const value = parseMachineReadable(output).OSTypeId;
  return value && value !== 'Other' ? value : undefined;
}

export interface StorageSlot {
  controller: string;
  device: number;
  port: number;
}

/**
 * Where the disk and the DVD drive go. `createvm --default` adds IDE and SATA controllers to x86 VMs, and a single
 * VirtioSCSI controller to ARM VMs (Apple silicon).
 */
export function storageLayout(arm: boolean): { disk: StorageSlot; dvd: StorageSlot } {
  return arm
    ? { disk: { controller: 'VirtioSCSI', port: 0, device: 0 }, dvd: { controller: 'VirtioSCSI', port: 1, device: 0 } }
    : { disk: { controller: 'SATA', port: 0, device: 0 }, dvd: { controller: 'IDE', port: 1, device: 0 } };
}

/** VBoxManage, as the user: VMs belong to the user who created them */
export async function vboxManage(args: string, options: { safe?: boolean } = {}) {
  const $ = getPty();
  return options.safe ? $.spawnSafe(`VBoxManage ${args}`) : $.spawn(`VBoxManage ${args}`);
}

export async function listVms(): Promise<string[]> {
  const { data, status } = await getPty().spawnSafe('VBoxManage list vms');
  return status === SpawnStatus.SUCCESS ? parseVmList(data) : [];
}

/**
 * The packages with VirtualBox's kernel modules on Arch, for the package of the running kernel (`pacman -Qqo
 * /usr/lib/modules/$(uname -r)/vmlinuz`): prebuilt modules for Arch's stock `linux`, otherwise DKMS builds them against
 * the kernel's headers (linux-lts-headers, linux-zen-headers, Manjaro's linux66-headers, linux-cachyos-headers...).
 */
export function archHostModulePackages(kernelPackage: string | undefined): string[] {
  const pkg = kernelPackage?.trim();
  if (pkg === 'linux') {
    return ['virtualbox-host-modules-arch'];
  }

  return ['virtualbox-host-dkms', pkg ? `${pkg}-headers` : 'linux-headers'];
}
