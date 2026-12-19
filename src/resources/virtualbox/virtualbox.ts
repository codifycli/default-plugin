import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  PackageManager,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { shellArg } from '../../utils/shell-escape.js';
import { APT_KEY_PATH, APT_SOURCE_PATH, aptSourceLine, archHostModulePackages, debianCodename, DNF_REPO_PATH, DOWNLOAD_BASE, hasExtensionPack, KEY_URLS, linuxPackageName, listVms, macDmgName, parseVersion } from './virtualbox-utils.js';

const MAC_APP = '/Applications/VirtualBox.app';

const schema = z
  .object({
    extensionPack: z
      .boolean()
      .optional()
      .describe('Install Oracle\'s Extension Pack, for USB 3 passthrough, disk encryption and remote display (VRDP). It is free for personal and evaluation use only: other uses need a license from Oracle (PUEL). Defaults to false.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/virtualbox/README.md' })
  .describe('Installs Oracle VirtualBox, the desktop app and VBoxManage command for running virtual machines, from Oracle\'s own packages: the installer on macOS, Oracle\'s apt or dnf repository on Linux (x86_64).');

export type VirtualBoxConfig = z.infer<typeof schema>;

const exampleWithVm: ExampleConfig = {
  title: 'VirtualBox and an Ubuntu VM',
  description: 'Install VirtualBox and create an Ubuntu Desktop VM that installs itself, with an account and the Guest Additions.',
  configs: [
    { type: 'virtualbox' },
    {
      type: 'virtualbox-vm',
      vmName: 'Ubuntu',
      iso: 'https://releases.ubuntu.com/26.04/ubuntu-26.04.1-desktop-amd64.iso',
      account: { username: 'dev', password: '${{ secrets.user.VM_PASSWORD }}' },
      memory: 8192,
      cpus: 4,
      diskSize: 64,
    },
  ],
};

const exampleExtensionPack: ExampleConfig = {
  title: 'VirtualBox with the Extension Pack',
  description: 'Install VirtualBox with Oracle\'s Extension Pack, for USB 3 devices in your VMs. Check the license first: it is free for personal use only.',
  configs: [{
    type: 'virtualbox',
    extensionPack: true,
  }],
};

export class VirtualBoxResource extends Resource<VirtualBoxConfig> {
  getSettings(): ResourceSettings<VirtualBoxConfig> {
    return {
      id: 'virtualbox',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        extensionPack: { type: 'boolean', canModify: true },
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['vbox', 'vboxmanage', 'oracle', 'virtual-machine', 'vm', 'virtualization', 'hypervisor'],
        homepage: 'https://www.virtualbox.org',
        alternatives: ['utm'],
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleWithVm,
          example2: exampleExtensionPack,
        },
      },
    };
  }

  async refresh(): Promise<Partial<VirtualBoxConfig> | null> {
    const $ = getPty();
    const installed = await $.spawnSafe('VBoxManage --version');
    if (installed.status !== SpawnStatus.SUCCESS || !parseVersion(installed.data)) {
      return null;
    }

    const extpacks = await $.spawnSafe('VBoxManage list extpacks');
    return { extensionPack: extpacks.status === SpawnStatus.SUCCESS && hasExtensionPack(extpacks.data) };
  }

  async create(plan: CreatePlan<VirtualBoxConfig>): Promise<void> {
    const version = await latestVersion();
    await (Utils.isMacOS() ? installOnMac(version) : installOnLinux(version));
    await checkKernelModule();

    if (plan.desiredConfig.extensionPack) {
      await installExtensionPack();
    }
  }

  async modify(pc: ParameterChange<VirtualBoxConfig>, _plan: ModifyPlan<VirtualBoxConfig>): Promise<void> {
    if (pc.name === 'extensionPack') {
      await (pc.newValue ? installExtensionPack() : uninstallExtensionPack());
    }
  }

  async destroy(_plan: DestroyPlan<VirtualBoxConfig>): Promise<void> {
    const vms = await listVms();
    if (vms.length > 0) {
      throw new Error(`VirtualBox still has these VMs: ${vms.join(', ')}. Destroy their virtualbox-vm resources first, or delete them in VirtualBox (or with \`VBoxManage unregistervm <name> --delete\`).`);
    }

    await (Utils.isMacOS() ? uninstallOnMac() : uninstallOnLinux());
  }
}

async function latestVersion(): Promise<string> {
  const response = await fetch(`${DOWNLOAD_BASE}/LATEST-STABLE.TXT`);
  const version = response.ok ? parseVersion(await response.text()) : undefined;
  if (!version) {
    throw new Error(`Unable to find the latest VirtualBox version at ${DOWNLOAD_BASE}/LATEST-STABLE.TXT (HTTP ${response.status}).`);
  }

  return version;
}

async function installedVersion(): Promise<string> {
  const { data } = await getPty().spawn('VBoxManage --version');
  const version = parseVersion(data);
  if (!version) {
    throw new Error(`Unable to read the VirtualBox version from: ${data}`);
  }

  return version;
}

function linuxLayout(): 'arch' | 'debian' | 'rpm' {
  if (Utils.isDebianBased()) {
    return 'debian';
  }

  if (Utils.isRedhatBased()) {
    return 'rpm';
  }

  if (Utils.isArchBased()) {
    return 'arch';
  }

  throw new Error('VirtualBox can be installed on Debian based (Debian, Ubuntu, Mint), Red Hat based (Fedora, RHEL, Rocky, Alma) and Arch based (Arch, Manjaro, EndeavourOS) systems.');
}

async function installOnLinux(version: string): Promise<void> {
  if (await Utils.isArmArch()) {
    throw new Error('Oracle builds VirtualBox for x86_64 Linux only. On ARM Linux, use libvirt instead.');
  }

  const $ = getPty();
  const layout = linuxLayout();

  if (layout === 'arch') {
    // Oracle has no Arch repository: Arch packages VirtualBox itself, usually within days of Oracle's release
    const kernel = await $.spawnSafe(`pacman -Qqo /usr/lib/modules/${os.release()}/vmlinuz`);
    const modules = archHostModulePackages(kernel.status === SpawnStatus.SUCCESS ? kernel.data : undefined);
    await Utils.installViaPkgMgr(['virtualbox', ...modules].join(' '), undefined, PackageManager.PACMAN);
    await $.spawnSafe('modprobe vboxdrv', { requiresRoot: true });
  } else if (layout === 'debian') {
    const codename = debianCodename(await fs.readFile('/etc/os-release', 'utf8'));
    if (!codename) {
      throw new Error('Unable to read the release codename from /etc/os-release, which the VirtualBox repository needs.');
    }

    // The kernel modules are built when the package installs, against the running kernel's headers
    await Utils.installViaPkgMgr('gcc make perl', undefined, PackageManager.APT);
    await installHeaders(`linux-headers-$(uname -r)`, PackageManager.APT);
    await downloadKey();
    await writeRootFile(APT_SOURCE_PATH, aptSourceLine(codename) + '\n');
    Utils.log(`Added Oracle's VirtualBox repository to ${APT_SOURCE_PATH}.`);
    await Utils.installViaPkgMgr(linuxPackageName(version, 'debian'), undefined, PackageManager.APT);
  } else {
    const flavor = (await Utils.isFedora()) ? 'fedora' : 'el';
    await Utils.installViaPkgMgr('gcc make perl elfutils-libelf-devel', undefined, PackageManager.DNF);
    await installHeaders(`kernel-devel-$(uname -r)`, PackageManager.DNF);
    await downloadFile(`${DOWNLOAD_BASE}/rpm/${flavor}/virtualbox.repo`, DNF_REPO_PATH, { requiresRoot: true });
    Utils.log(`Added Oracle's VirtualBox repository to ${DNF_REPO_PATH}.`);
    await Utils.installViaPkgMgr(linuxPackageName(version, 'rpm'), undefined, PackageManager.DNF);
  }

  // Members of vboxusers can pass USB devices to their VMs
  const user = Utils.getUser();
  await $.spawnSafe(`usermod -aG vboxusers ${shellArg(user)}`, { requiresRoot: true });
  Utils.log(`Added ${user} to the vboxusers group, so VMs can use USB devices (after you log out and back in).`);
}

/** Headers for the running kernel. Cloud and custom kernels may have none in the repositories: the install goes on. */
/** Oracle's apt signing key, from the first of KEY_URLS that answers */
async function downloadKey(): Promise<void> {
  let lastError: unknown;
  for (const url of KEY_URLS) {
    try {
      await downloadFile(url, APT_KEY_PATH, { requiresRoot: true });
      return;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
}

async function installHeaders(pkg: string, manager: PackageManager): Promise<void> {
  try {
    await Utils.installViaPkgMgr(pkg, undefined, manager);
  } catch {
    Utils.log(`Couldn't install ${pkg.replace('$(uname -r)', os.release())}, needed to build VirtualBox's kernel modules. Install the headers of your kernel and run \`sudo /sbin/vboxconfig\`.`);
  }
}

async function installOnMac(version: string): Promise<void> {
  const $ = getPty();
  const listing = await fetch(`${DOWNLOAD_BASE}/${version}/`);
  const dmg = macDmgName(await listing.text(), version, await Utils.isArmArch());
  if (!dmg) {
    throw new Error(`Unable to find the macOS installer of VirtualBox ${version} at ${DOWNLOAD_BASE}/${version}/.`);
  }

  await withMountedDmg(`${DOWNLOAD_BASE}/${version}/${dmg}`, async (volume) => {
    await $.spawn(`installer -pkg ${shellArg(path.join(volume, 'VirtualBox.pkg'))} -target /`, { requiresRoot: true });
  });

  if (!(await Utils.isArmArch())) {
    Utils.log('On Intel Macs, VirtualBox needs its kernel extension: allow "Oracle America" in System Settings › Privacy & Security, then restart.');
  }
}

/** Downloads a DMG, mounts it, runs `use` with the mount point and cleans everything up */
async function withMountedDmg(url: string, use: (volume: string) => Promise<void>): Promise<void> {
  const $ = getPty();
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-virtualbox-'));
  const dmg = path.join(temporaryDir, 'VirtualBox.dmg');
  const volume = path.join(temporaryDir, 'volume');

  try {
    await downloadFile(url, dmg);
    await $.spawn(`hdiutil attach -nobrowse -readonly -mountpoint ${shellArg(volume)} ${shellArg(dmg)}`);
    try {
      await use(volume);
    } finally {
      await $.spawnSafe(`hdiutil detach ${shellArg(volume)}`);
    }
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}

/**
 * VirtualBox runs without its kernel driver, but no VM starts. Most often Secure Boot keeps the unsigned module out,
 * which only the user can fix (enroll a key at boot).
 */
async function checkKernelModule(): Promise<void> {
  if (!Utils.isLinux()) {
    return;
  }

  const $ = getPty();
  const { data } = await $.spawnSafe('VBoxManage --version');
  if (!data.includes('kernel module is not loaded') && !data.includes('vboxdrv')) {
    return;
  }

  const secureBoot = await $.spawnSafe('mokutil --sb-state');
  Utils.log(secureBoot.data.includes('enabled')
    ? 'VirtualBox is installed, but Secure Boot keeps its kernel module from loading, so VMs can\'t start yet. Sign the module and enroll the key at the next boot (see VirtualBox\'s Linux install notes), or turn off Secure Boot.'
    : Utils.isArchBased()
      ? 'VirtualBox is installed, but its kernel module isn\'t loaded, so VMs can\'t start yet. If you just updated the kernel, restart; otherwise run `sudo modprobe vboxdrv`.'
      : 'VirtualBox is installed, but its kernel module isn\'t loaded, so VMs can\'t start yet. Install the headers of your kernel and run `sudo /sbin/vboxconfig`.');
}

async function installExtensionPack(): Promise<void> {
  const version = await installedVersion();
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-virtualbox-'));
  try {
    const file = path.join(temporaryDir, `Oracle_VirtualBox_Extension_Pack-${version}.vbox-extpack`);
    await downloadFile(`${DOWNLOAD_BASE}/${version}/Oracle_VirtualBox_Extension_Pack-${version}.vbox-extpack`, file);
    // Answers the license question: the user asked for the pack, and the schema and README say what its license allows
    await getPty().spawn(`yes | VBoxManage extpack install --replace ${shellArg(file)}`, { requiresRoot: true });
    Utils.log('Installed the VirtualBox Extension Pack. Its license (PUEL) allows personal and evaluation use only.');
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}

async function uninstallExtensionPack(): Promise<void> {
  await getPty().spawn('VBoxManage extpack uninstall "Oracle VirtualBox Extension Pack"', { requiresRoot: true });
}

async function uninstallOnLinux(): Promise<void> {
  const $ = getPty();
  const layout = linuxLayout();

  if (layout === 'arch') {
    // Removes only the ones that are installed. No repository to remove.
    await Utils.uninstallViaPkgMgr('virtualbox virtualbox-host-modules-arch virtualbox-host-dkms', undefined, PackageManager.PACMAN);
    return;
  }

  const query = layout === 'debian'
    ? await $.spawnSafe('dpkg-query -W -f \'${Package} ${Status}\\n\' \'virtualbox-*\'')
    : await $.spawnSafe('rpm -qa --qf \'%{NAME} installed\\n\' \'VirtualBox-*\'');
  const packages = query.data.split('\n')
    .filter((line) => line.includes('installed') && !line.includes('not-installed'))
    .map((line) => line.split(' ')[0])
    .filter((name) => /^(virtualbox|VirtualBox)-\d+\.\d+$/.test(name));

  for (const pkg of packages) {
    await Utils.uninstallViaPkgMgr(pkg, undefined, layout === 'debian' ? PackageManager.APT : PackageManager.DNF);
  }

  const files = layout === 'debian' ? [APT_SOURCE_PATH, APT_KEY_PATH] : [DNF_REPO_PATH];
  await $.spawn(`rm -f ${files.map((f) => shellArg(f)).join(' ')}`, { requiresRoot: true });
  Utils.log(`Removed Oracle's VirtualBox repository (${files.join(', ')}).`);
}

/** Oracle's own uninstaller, from the installer of the version that is installed */
async function uninstallOnMac(): Promise<void> {
  const version = await installedVersion();
  const listing = await fetch(`${DOWNLOAD_BASE}/${version}/`);
  const dmg = macDmgName(await listing.text(), version, await Utils.isArmArch());
  if (!dmg) {
    throw new Error(`Unable to find the macOS installer of VirtualBox ${version}, which has its uninstaller. Uninstall it by hand, or remove ${MAC_APP}.`);
  }

  await withMountedDmg(`${DOWNLOAD_BASE}/${version}/${dmg}`, async (volume) => {
    await getPty().spawn(`${shellArg(path.join(volume, 'VirtualBox_Uninstall.tool'))} --unattended`, { requiresRoot: true });
  });

  // What Homebrew's cask also cleans up: the installer receipts and a tool the uninstaller leaves
  await getPty().spawnSafe(
    'for p in $(pkgutil --pkgs="org\\.virtualbox\\.pkg\\..*"); do pkgutil --forget "$p"; done; rm -f /usr/local/bin/vboximg-mount',
    { requiresRoot: true },
  );
}

/** Writes a root owned file (mode 644) */
async function writeRootFile(destination: string, content: string): Promise<void> {
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-virtualbox-'));
  try {
    const file = path.join(temporaryDir, path.basename(destination));
    await fs.writeFile(file, content);
    await getPty().spawn(`install -D -m 644 ${shellArg(file)} ${shellArg(destination)}`, { requiresRoot: true });
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}
