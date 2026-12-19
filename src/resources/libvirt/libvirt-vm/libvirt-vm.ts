import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  untildify,
  z,
} from '@codifycli/plugin-core';
import { OS, ParameterOperation, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../../utils/download.js';
import { guestHostname } from '../../../utils/guest-hostname.js';
import { shellArg } from '../../../utils/shell-escape.js';
import {
  IMAGES_DIR,
  LIBVIRT_URI,
  buildMetaData,
  buildUserData,
  fileNameFromUrl,
  isRunningState,
  isUrl,
  listDomains,
  parseAutostart,
  parseCapacityGiB,
  parseDomainDisks,
  parseDomainXml,
  virshCommand,
  virshRead,
  virshWrite,
  vmDiskPath,
  vmSeedIsoPath,
} from '../libvirt-utils.js';

const DEFAULT_MEMORY = 2048;
const DEFAULT_CPUS = 2;
const DEFAULT_DISK_SIZE = 20;
const SHUTDOWN_WAIT_MS = 120_000;
const SSH_PUBLIC_KEYS = ['id_ed25519.pub', 'id_ecdsa.pub', 'id_rsa.pub'];

const schema = z
  .object({
    vmName: z
      .string()
      .regex(/^[A-Za-z\d][\w.-]*$/)
      .describe('Name of the VM in libvirt and virt-manager, e.g. "ubuntu-dev". Letters, digits, dots, dashes and underscores. It identifies the VM, so renaming it creates a new one.'),
    image: z
      .string()
      .optional()
      .describe('Cloud image to create the VM from, as a path or an https URL, e.g. "https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-amd64.img". The VM boots ready to use and cloud-init sets it up. Only used when the VM is created.'),
    iso: z
      .string()
      .optional()
      .describe('Installer ISO to boot instead of a cloud image, as a path or an https URL. You click through the installer in virt-manager. Only used when the VM is created.'),
    osVariant: z
      .string()
      .regex(/^[\w.-]+$/)
      .optional()
      .describe('The guest OS as libvirt names it, e.g. "ubuntu24.04" or "debian12" (`virt-install --osinfo list`), so it gets the right virtual hardware. Detected from an ISO when left out, generic otherwise. Only used when the VM is created.'),
    memory: z
      .number()
      .int()
      .min(256)
      .optional()
      .describe('Memory in MiB, e.g. 4096 for 4 GB. Defaults to 2048. A change applies the next time the VM boots.'),
    cpus: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe('Number of virtual CPUs. Defaults to 2. A change applies the next time the VM boots.'),
    diskSize: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe('Size of the disk in GB. Defaults to 20. The disk can grow later but never shrink; cloud images grow their filesystem on the next boot.'),
    cloudInit: z
      .object({
        user: z.string().regex(/^[a-z_][\w-]*$/).optional().describe('User to create in the VM, with sudo. Defaults to your user name.'),
        password: z.string().min(1).optional().describe('Password of the user, for the console and SSH. Leave it out to log in with your SSH keys only.'),
        sshAuthorizedKeys: z.array(z.string().describe('A public key, e.g. "ssh-ed25519 AAAA... me@laptop".')).optional().describe('Public SSH keys that can log in as the user. Defaults to your ~/.ssh/id_ed25519.pub, id_ecdsa.pub and id_rsa.pub.'),
        packages: z.array(z.string().describe('A package name, e.g. "git".')).optional().describe('Packages to install on the first boot, with the guest\'s own package manager.'),
      })
      .optional()
      .describe('First boot setup of a VM made from a cloud image: its user, password, SSH keys and packages. Only used when the VM is created.'),
    running: z
      .boolean()
      .optional()
      .describe('true starts the VM (and keeps it started on every apply), false shuts it down. Leave it out to leave the VM as it is. New VMs are started unless this is false.'),
    autostart: z
      .boolean()
      .optional()
      .describe('Start the VM when the machine boots.'),
  })
  .superRefine((config, ctx) => {
    if (config.image && config.iso) {
      ctx.addIssue({ code: 'custom', path: ['iso'], message: 'Give either image (a cloud image) or iso (an installer), not both' });
    }

    if (config.cloudInit && config.iso) {
      ctx.addIssue({ code: 'custom', path: ['cloudInit'], message: 'cloudInit only applies to cloud images (image), not to an installer ISO' });
    }

    if (config.iso && config.running === false) {
      ctx.addIssue({ code: 'custom', path: ['running'], message: 'A VM made from an installer ISO is started to boot the installer, so it can\'t stay shut down' });
    }
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/libvirt/libvirt-vm/README.md' })
  .describe('Creates a KVM virtual machine with libvirt on Linux, from a cloud image set up by cloud-init (user, SSH keys, packages) or from an installer ISO. Sets its memory, CPUs and disk size, starts or stops it and can start it at boot. Rules: image or iso, not both; cloudInit needs image. Linux only.');

export type LibvirtVmConfig = z.infer<typeof schema>;

const defaultConfig: Partial<LibvirtVmConfig> = {
  vmName: '<Replace me here!>',
  image: 'https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-amd64.img',
  memory: 2048,
  cpus: 2,
  diskSize: 20,
};

const exampleCloudImage: ExampleConfig = {
  title: 'Ubuntu VM from a cloud image',
  description: 'Create an Ubuntu 24.04 VM that boots ready to use, with your SSH keys, a password for the console and a few packages, started with the machine.',
  configs: [
    { type: 'libvirt', os: ['linux'] },
    {
      type: 'libvirt-vm',
      vmName: 'ubuntu-dev',
      image: 'https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-amd64.img',
      osVariant: 'ubuntu24.04',
      memory: 4096,
      cpus: 4,
      diskSize: 40,
      cloudInit: {
        password: '${{ secrets.user.VM_PASSWORD }}',
        packages: ['git', 'curl', 'build-essential'],
      },
      autostart: true,
      os: ['linux'],
    },
  ],
};

const exampleIso: ExampleConfig = {
  title: 'Ubuntu Desktop from the installer',
  description: 'Create a VM that boots the Ubuntu Desktop installer, for a full desktop you install yourself in virt-manager.',
  configs: [
    { type: 'libvirt', virtManager: true, os: ['linux'] },
    {
      type: 'libvirt-vm',
      vmName: 'ubuntu-desktop',
      iso: 'https://releases.ubuntu.com/26.04/ubuntu-26.04.1-desktop-amd64.iso',
      memory: 8192,
      cpus: 4,
      diskSize: 64,
      os: ['linux'],
    },
  ],
};

export class LibvirtVmResource extends Resource<LibvirtVmConfig> {
  /** Plans whose changes were all applied by the first modify() call */
  private readonly modifiedPlans = new WeakSet<object>();

  getSettings(): ResourceSettings<LibvirtVmConfig> {
    return {
      id: 'libvirt-vm',
      operatingSystems: [OS.Linux],
      requires: ['libvirt'],
      dependencies: ['libvirt'],
      schema,
      parameterSettings: {
        memory: { type: 'number', canModify: true, primary: true },
        cpus: { type: 'number', canModify: true, primary: true },
        diskSize: { type: 'number', canModify: true, primary: true },
        running: { type: 'boolean', canModify: true },
        autostart: { type: 'boolean', canModify: true },
        // Only used when the VM is created: changing them never recreates (and so deletes) the VM
        image: { setting: true, primary: true },
        iso: { setting: true },
        osVariant: { setting: true },
        cloudInit: { setting: true },
        'cloudInit.password': { isSensitive: true },
      },
      allowMultiple: {
        identifyingParameters: ['vmName'],
        async findAllParameters() {
          return (await listDomains()).map((vmName) => ({ vmName }));
        },
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['kvm', 'qemu', 'virsh', 'virt-install', 'virt-manager', 'virtual-machine', 'vm', 'cloud-init', 'ubuntu', 'debian', 'fedora', 'iso'],
        homepage: 'https://libvirt.org',
        alternatives: ['virtualbox-vm'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleCloudImage,
          example2: exampleIso,
        },
      },
    };
  }

  async refresh(parameters: Partial<LibvirtVmConfig>): Promise<Partial<LibvirtVmConfig> | null> {
    const { vmName: name } = parameters;
    if (!name) {
      return null;
    }

    const state = await virshRead(`domstate ${shellArg(name)}`);
    if (state.status !== SpawnStatus.SUCCESS) {
      return null; // virsh isn't installed or there is no VM with this name
    }

    const xml = await virshRead(`dumpxml --inactive ${shellArg(name)}`);
    const { memoryMiB, vcpus } = parseDomainXml(xml.data);
    const info = await virshRead(`dominfo ${shellArg(name)}`);

    return {
      vmName: name,
      memory: memoryMiB,
      cpus: vcpus,
      diskSize: await readDiskSize(name),
      running: isRunningState(state.data),
      autostart: parseAutostart(info.data),
    };
  }

  async create(plan: CreatePlan<LibvirtVmConfig>): Promise<void> {
    const config = plan.desiredConfig;
    if (!config.image && !config.iso) {
      throw new Error(`Give the "${config.vmName}" VM an image (a cloud image) or an iso (an installer) to create it from.`);
    }

    // A character device: fileExists() only answers true for regular files
    if (!(await FileUtils.exists('/dev/kvm'))) {
      throw new Error('This machine has no /dev/kvm, so libvirt can\'t run VMs with hardware virtualization. Turn on '
        + 'virtualization (VT-x or AMD-V) in the BIOS, or nested virtualization when this machine is itself a VM.');
    }

    const disk = vmDiskPath(config.vmName);
    if (await FileUtils.fileExists(disk)) {
      throw new Error(`${disk} already exists. Codify doesn't overwrite a disk: delete it or pick another name.`);
    }

    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-libvirt-'));
    try {
      await (config.image ? createFromImage(config, temporaryDir) : createFromIso(config, temporaryDir));
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }

  async modify(_pc: ParameterChange<LibvirtVmConfig>, plan: ModifyPlan<LibvirtVmConfig>): Promise<void> {
    // Every change is applied by the first call, in order: shut down, change, start
    if (this.modifiedPlans.has(plan)) {
      return;
    }

    this.modifiedPlans.add(plan);

    const { vmName: name, running } = plan.desiredConfig;
    const current = plan.currentConfig;
    const changed = new Set(plan.changeSet.parameterChanges
      .filter((c) => c.operation === ParameterOperation.ADD || c.operation === ParameterOperation.MODIFY)
      .map((c) => c.name));

    if (changed.has('running') && running === false && current.running) {
      await shutDown(name);
    }

    if (changed.has('memory') && plan.desiredConfig.memory) {
      await setMemory(name, plan.desiredConfig.memory, current.memory);
    }

    if (changed.has('cpus') && plan.desiredConfig.cpus) {
      await setCpus(name, plan.desiredConfig.cpus, current.cpus);
    }

    if ((changed.has('memory') || changed.has('cpus')) && current.running && running !== false) {
      Utils.log(`The new memory and CPU count of ${name} apply the next time it boots. Restart it when it suits you.`);
    }

    if (changed.has('diskSize') && plan.desiredConfig.diskSize) {
      await growDisk(name, plan.desiredConfig.diskSize, current.diskSize, Boolean(current.running) && running !== false);
    }

    if (changed.has('autostart') && plan.desiredConfig.autostart !== undefined) {
      await virshWrite(`autostart ${plan.desiredConfig.autostart ? '' : '--disable '}${shellArg(name)}`);
    }

    if (changed.has('running') && running && !current.running) {
      await virshWrite(`start ${shellArg(name)}`);
    }
  }

  async destroy(plan: DestroyPlan<LibvirtVmConfig>): Promise<void> {
    const { vmName: name } = plan.currentConfig;
    const disks = parseDomainDisks((await virshRead(`domblklist --details ${shellArg(name)}`)).data);

    if (plan.currentConfig.running) {
      await virshWrite(`destroy ${shellArg(name)}`, { safe: true }); // Pulls the plug: the VM and its disk are deleted next
    }

    const undefine = await virshWrite(`undefine --nvram ${shellArg(name)}`, { safe: true });
    if (undefine.status !== SpawnStatus.SUCCESS) {
      await virshWrite(`undefine ${shellArg(name)}`);
    }

    // Only the files Codify created for this VM. Installer ISOs and disks of VMs made elsewhere stay.
    const ours = new Set([vmDiskPath(name), vmSeedIsoPath(name)]);
    await getPty().spawn(`rm -f ${[...ours].map((file) => shellArg(file)).join(' ')}`, { requiresRoot: true });

    const kept = disks.filter((d) => d.device === 'disk' && d.source !== '-' && !ours.has(d.source)).map((d) => d.source);
    if (kept.length > 0) {
      Utils.log(`Kept the disks of ${name} that Codify didn't create: ${kept.join(', ')}`);
    }
  }
}

async function createFromImage(config: LibvirtVmConfig, temporaryDir: string): Promise<void> {
  const $ = getPty();
  const disk = vmDiskPath(config.vmName);
  const seed = vmSeedIsoPath(config.vmName);

  // The image becomes the VM's own disk: a copy, so the downloaded image can be reused or deleted
  const source = isUrl(config.image!)
    ? await download(config.image!, temporaryDir)
    : path.resolve(untildify(config.image!));
  await $.spawn(`qemu-img convert -O qcow2 ${shellArg(source)} ${shellArg(disk)}`, { requiresRoot: true });
  await $.spawn(`qemu-img resize ${shellArg(disk)} ${config.diskSize ?? DEFAULT_DISK_SIZE}G`, { requiresRoot: true });

  const cloudInit = config.cloudInit ?? {};
  const sshAuthorizedKeys = cloudInit.sshAuthorizedKeys ?? await defaultSshKeys();
  const user = cloudInit.user ?? Utils.getUser();
  await fs.writeFile(path.join(temporaryDir, 'user-data'), buildUserData({
    hostname: guestHostname(config.vmName),
    packages: cloudInit.packages ?? [],
    password: cloudInit.password,
    sshAuthorizedKeys,
    user,
  }), { mode: 0o600 });
  await fs.writeFile(path.join(temporaryDir, 'meta-data'), buildMetaData(guestHostname(config.vmName)));
  await $.spawn(`xorriso -as mkisofs -output ${shellArg(seed)} -volid cidata -joliet -rock user-data meta-data`, {
    cwd: temporaryDir,
    requiresRoot: true,
  });

  if (sshAuthorizedKeys.length === 0 && !cloudInit.password) {
    Utils.log(`${config.vmName} has no SSH key or password for ${user}: add an SSH key to ~/.ssh or set cloudInit.password to be able to log in.`);
  }

  const args = [
    ...commonInstallArgs(config),
    '--import',
    `--disk ${shellArg(`path=${disk},format=qcow2,bus=virtio`)}`,
    `--disk ${shellArg(`path=${seed},device=cdrom`)}`,
  ];

  if (config.running === false) {
    // Defined but not started. cloud-init sets the VM up on its first boot.
    const xml = path.join(IMAGES_DIR, `.codify-${config.vmName}.xml`);
    await $.spawn(`virt-install ${args.join(' ')} --print-xml > ${shellArg(xml)} && ${virshCommand(`define ${shellArg(xml)}`)}; status=$?; rm -f ${shellArg(xml)}; exit $status`, { requiresRoot: true });
    if (config.autostart) {
      await virshWrite(`autostart ${shellArg(config.vmName)}`);
    }

    return;
  }

  await $.spawn(`virt-install ${args.join(' ')} --noautoconsole`, { requiresRoot: true });
}

async function createFromIso(config: LibvirtVmConfig, temporaryDir: string): Promise<void> {
  // The installer must be readable by the qemu user, which can't open files in most home folders: it goes in the pool
  const iso = isUrl(config.iso!)
    ? path.join(IMAGES_DIR, fileNameFromUrl(config.iso!))
    : path.resolve(untildify(config.iso!));
  const pooled = path.dirname(iso) === IMAGES_DIR ? iso : path.join(IMAGES_DIR, path.basename(iso));

  if (!(await FileUtils.fileExists(pooled))) {
    if (isUrl(config.iso!)) {
      await downloadFile(config.iso!, pooled, { requiresRoot: true });
    } else {
      await getPty().spawn(`install -m 644 ${shellArg(iso)} ${shellArg(pooled)}`, { requiresRoot: true });
    }
  }

  const args = [
    ...commonInstallArgs(config),
    `--cdrom ${shellArg(pooled)}`,
    `--disk ${shellArg(`path=${vmDiskPath(config.vmName)},size=${config.diskSize ?? DEFAULT_DISK_SIZE},format=qcow2,bus=virtio`)}`,
    '--noautoconsole',
  ];
  await getPty().spawn(`virt-install ${args.join(' ')}`, { cwd: temporaryDir, requiresRoot: true });
  Utils.log(`${config.vmName} is booting the installer: open it in virt-manager (or \`virt-viewer -c ${LIBVIRT_URI} ${config.vmName}\`) to install.`);
}

function commonInstallArgs(config: LibvirtVmConfig): string[] {
  return [
    `--connect ${LIBVIRT_URI}`,
    `--name ${shellArg(config.vmName)}`,
    `--memory ${config.memory ?? DEFAULT_MEMORY}`,
    `--vcpus ${config.cpus ?? DEFAULT_CPUS}`,
    `--osinfo ${config.osVariant ? shellArg(config.osVariant) : 'detect=on,require=off'}`,
    '--network network=default,model=virtio',
    ...(config.autostart ? ['--autostart'] : []),
  ];
}

async function download(url: string, directory: string): Promise<string> {
  const file = path.join(directory, fileNameFromUrl(url));
  await downloadFile(url, file);
  return file;
}

async function defaultSshKeys(): Promise<string[]> {
  const keys: string[] = [];
  for (const file of SSH_PUBLIC_KEYS) {
    try {
      keys.push((await fs.readFile(path.join(os.homedir(), '.ssh', file), 'utf8')).trim());
    } catch {
      // No key of this kind
    }
  }

  return keys.filter(Boolean);
}

/** Size of the VM's first disk, in GB */
async function readDiskSize(name: string): Promise<number | undefined> {
  const disk = await firstDisk(name);
  if (!disk) {
    return undefined;
  }

  const info = await virshRead(`domblkinfo ${shellArg(name)} ${shellArg(disk.target)}`);
  return info.status === SpawnStatus.SUCCESS ? parseCapacityGiB(info.data) : undefined;
}

async function firstDisk(name: string) {
  const { data } = await virshRead(`domblklist --details ${shellArg(name)}`);
  return parseDomainDisks(data).find((d) => d.device === 'disk' && d.source !== '-');
}

async function setMemory(name: string, memory: number, previous?: number): Promise<void> {
  const commands = [`setmaxmem ${shellArg(name)} ${memory}M --config`, `setmem ${shellArg(name)} ${memory}M --config`];
  // The current memory can't be above the maximum: raise the maximum first, lower it last
  for (const command of (previous !== undefined && memory < previous) ? commands.reverse() : commands) {
    await virshWrite(command);
  }
}

async function setCpus(name: string, cpus: number, previous?: number): Promise<void> {
  const commands = [`setvcpus ${shellArg(name)} ${cpus} --maximum --config`, `setvcpus ${shellArg(name)} ${cpus} --config`];
  for (const command of (previous !== undefined && cpus < previous) ? commands.reverse() : commands) {
    await virshWrite(command);
  }
}

async function growDisk(name: string, size: number, previous: number | undefined, running: boolean): Promise<void> {
  if (previous !== undefined && size < previous) {
    throw new Error(`The disk of ${name} is ${previous} GB and can't shrink to ${size} GB. Set diskSize to ${previous} or more.`);
  }

  const disk = await firstDisk(name);
  if (!disk) {
    throw new Error(`${name} has no disk to resize.`);
  }

  await (running
    ? virshWrite(`blockresize ${shellArg(name)} ${shellArg(disk.target)} ${size}G`)
    : getPty().spawn(`qemu-img resize ${shellArg(disk.source)} ${size}G`, { requiresRoot: true }));
}

/** Asks the guest to shut down (ACPI) and waits until it is off */
async function shutDown(name: string): Promise<void> {
  await virshWrite(`shutdown ${shellArg(name)}`);

  const deadline = Date.now() + SHUTDOWN_WAIT_MS;
  while (Date.now() < deadline) {
    const state = await getPty().spawnSafe(virshCommand(`domstate ${shellArg(name)}`, { readOnly: true }));
    if (state.status === SpawnStatus.SUCCESS && !isRunningState(state.data)) {
      return;
    }

    await new Promise((resolve) => {
      setTimeout(resolve, 2000);
    });
  }

  throw new Error(`${name} didn't shut down within 2 minutes. Shut it down from inside the VM, or force it off with \`virsh -c ${LIBVIRT_URI} destroy ${name}\`, then apply again.`);
}
