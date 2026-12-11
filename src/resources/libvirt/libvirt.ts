import {
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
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

import { shellArg } from '../../utils/shell-escape.js';
import { CpuArch, LinuxLayout, libvirtPackages, linuxLayout, listDomains, virshWrite } from './libvirt-utils.js';

const schema = z
  .object({
    virtManager: z
      .boolean()
      .optional()
      .describe('Also install virt-manager, the desktop app for creating, opening and managing libvirt VMs in a window. It shows the VMs that libvirt-vm creates.'),
    addUserToGroup: z
      .boolean()
      .optional()
      .describe('Add the current user to the libvirt group, so virsh and virt-manager can manage VMs without sudo. Takes effect after you log out and back in. Defaults to true.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/libvirt/README.md' })
  .describe('Installs libvirt with QEMU/KVM on Linux: the libvirt daemon, virsh, virt-install and, optionally, the virt-manager app, for running virtual machines. Linux only.');

export type LibvirtConfig = z.infer<typeof schema>;

const defaultConfig: Partial<LibvirtConfig> = {
  virtManager: true,
};

const exampleDesktop: ExampleConfig = {
  title: 'libvirt with virt-manager',
  description: 'Install KVM, libvirt and the virt-manager app, and let your user manage VMs without sudo.',
  configs: [{
    type: 'libvirt',
    virtManager: true,
    addUserToGroup: true,
    os: ['linux'],
  }],
};

const exampleWithVm: ExampleConfig = {
  title: 'libvirt and an Ubuntu VM',
  description: 'Install libvirt and create an Ubuntu VM from the official cloud image, with your SSH keys and a few packages already in it.',
  configs: [
    { type: 'libvirt', os: ['linux'] },
    {
      type: 'libvirt-vm',
      vmName: 'ubuntu-dev',
      image: 'https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-amd64.img',
      memory: 4096,
      cpus: 2,
      diskSize: 30,
      cloudInit: { packages: ['git', 'build-essential'] },
      os: ['linux'],
    },
  ],
};

export class LibvirtResource extends Resource<LibvirtConfig> {
  getSettings(): ResourceSettings<LibvirtConfig> {
    return {
      id: 'libvirt',
      operatingSystems: [OS.Linux],
      schema,
      parameterSettings: {
        virtManager: { type: 'boolean', canModify: true, primary: true },
        addUserToGroup: { type: 'boolean', canModify: true, default: true },
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['kvm', 'qemu', 'virsh', 'virt-install', 'virtual-machine', 'vm', 'virtualization', 'hypervisor'],
        homepage: 'https://libvirt.org',
        alternatives: ['virtualbox'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleDesktop,
          example2: exampleWithVm,
        },
      },
    };
  }

  async refresh(): Promise<Partial<LibvirtConfig> | null> {
    const $ = getPty();

    const installed = await $.spawnSafe('command -v virsh && command -v virt-install');
    if (installed.status !== SpawnStatus.SUCCESS) {
      return null;
    }

    const virtManager = await $.spawnSafe('command -v virt-manager');
    return {
      virtManager: virtManager.status === SpawnStatus.SUCCESS,
      addUserToGroup: await userInLibvirtGroup(),
    };
  }

  async create(plan: CreatePlan<LibvirtConfig>): Promise<void> {
    const layout = linuxLayout();
    const arch = await cpuArch();

    await installPackages(layout, libvirtPackages(layout, arch));
    if (plan.desiredConfig.virtManager) {
      await installPackages(layout, ['virt-manager']);
    }

    await enableDaemon();
    await enableDefaultNetwork();

    if (plan.desiredConfig.addUserToGroup ?? true) {
      await addUserToGroup();
    }

    if (!(await FileUtils.fileExists('/dev/kvm'))) {
      Utils.log('This machine has no /dev/kvm, so VMs would be emulated instead of using hardware virtualization. '
        + 'Turn on virtualization (VT-x or AMD-V) in the BIOS, or nested virtualization when this machine is itself a VM.');
    }
  }

  async modify(pc: ParameterChange<LibvirtConfig>, _plan: ModifyPlan<LibvirtConfig>): Promise<void> {
    const layout = linuxLayout();

    if (pc.name === 'virtManager') {
      await (pc.newValue
        ? installPackages(layout, ['virt-manager'])
        : Utils.uninstallViaPkgMgr('virt-manager', undefined, packageManager(layout)));
    }

    if (pc.name === 'addUserToGroup') {
      await (pc.newValue ? addUserToGroup() : removeUserFromGroup());
    }
  }

  async destroy(_plan: DestroyPlan<LibvirtConfig>): Promise<void> {
    // Removing libvirt with VMs still defined would leave their disks behind with nothing to run them
    const domains = await listDomains();
    if (domains.length > 0) {
      throw new Error(`libvirt still has these VMs: ${domains.join(', ')}. Destroy their libvirt-vm resources first, or delete them in virt-manager (or with \`virsh undefine --remove-all-storage <name>\`).`);
    }

    const layout = linuxLayout();
    if (await userInLibvirtGroup()) {
      await removeUserFromGroup();
    }

    const packages = [...libvirtPackages(layout, await cpuArch()), 'virt-manager'];
    await Utils.uninstallViaPkgMgr(packages.join(' '), undefined, packageManager(layout));
  }
}

async function cpuArch(): Promise<CpuArch> {
  return (await Utils.isArmArch()) ? 'arm64' : 'x64';
}

function packageManager(layout: LinuxLayout): PackageManager {
  return { arch: PackageManager.PACMAN, debian: PackageManager.APT, rpm: PackageManager.DNF }[layout];
}

async function installPackages(layout: LinuxLayout, packages: string[]): Promise<void> {
  await Utils.installViaPkgMgr(packages.join(' '), undefined, packageManager(layout));
}

/**
 * Debian and Ubuntu run the libvirtd daemon. Fedora, RHEL and Arch split it into one daemon per driver, started by their
 * sockets (libvirtd is still there, but no longer the default).
 */
async function enableDaemon(): Promise<void> {
  const $ = getPty();
  const modular = await $.spawnSafe('systemctl list-unit-files virtqemud.socket --no-legend');
  if (modular.status === SpawnStatus.SUCCESS && modular.data.includes('virtqemud.socket')) {
    await $.spawn('systemctl enable --now virtqemud.socket virtnetworkd.socket virtstoraged.socket', { requiresRoot: true });
    return;
  }

  await $.spawn('systemctl enable --now libvirtd', { requiresRoot: true });
}

/** The NAT network VMs connect to (virbr0). Packages define it, but it isn't always started or set to start at boot. */
async function enableDefaultNetwork(): Promise<void> {
  await virshWrite('net-autostart default', { safe: true });
  await virshWrite('net-start default', { safe: true }); // Fails when it is already running
}

/** Whether the user is listed in the libvirt group (`getent group libvirt`: `libvirt:x:120:alice,bob`) */
export function isGroupMember(getentOutput: string, user: string): boolean {
  const members = getentOutput.trim().split(':')[3] ?? '';
  return members.split(',').map((m) => m.trim()).includes(user);
}

async function userInLibvirtGroup(): Promise<boolean> {
  const { data, status } = await getPty().spawnSafe('getent group libvirt');
  return status === SpawnStatus.SUCCESS && isGroupMember(data, Utils.getUser());
}

async function addUserToGroup(): Promise<void> {
  const user = Utils.getUser();
  await getPty().spawn(`usermod -aG libvirt ${shellArg(user)}`, { requiresRoot: true });
  Utils.log(`Added ${user} to the libvirt group, so virsh and virt-manager can manage VMs without sudo.`);
  CodifyCliSender.sendApplyNote('Log out and back in to manage libvirt VMs without sudo.', 'libvirt');
}

async function removeUserFromGroup(): Promise<void> {
  const user = Utils.getUser();
  await getPty().spawnSafe(`gpasswd -d ${shellArg(user)} libvirt`, { requiresRoot: true });
  Utils.log(`Removed ${user} from the libvirt group.`);
}
