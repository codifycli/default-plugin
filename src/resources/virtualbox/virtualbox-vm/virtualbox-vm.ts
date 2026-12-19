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
  SSH_RULE,
  isRunningState,
  listVms,
  parseCapacityMiB,
  parseDetectedOsType,
  parseMachineReadable,
  parseSshPort,
  primaryDisk,
  sshRule,
  storageLayout,
  vboxManage,
} from '../virtualbox-utils.js';

const DEFAULT_MEMORY = 4096;
const DEFAULT_CPUS = 2;
const DEFAULT_DISK_SIZE = 32;
const SHUTDOWN_WAIT_MS = 120_000;
const DOWNLOADS_DIR = path.join(os.homedir(), 'Downloads');
const HARDWARE_PARAMETERS = ['memory', 'cpus', 'diskSize'] as const;

const schema = z
  .object({
    vmName: z
      .string()
      .regex(/^[\w][\w .-]*$/)
      .describe('Name of the VM in VirtualBox, e.g. "Ubuntu". It identifies the VM, so renaming it creates a new one.'),
    iso: z
      .string()
      .optional()
      .describe('Installer ISO, as a path or an https URL, e.g. an Ubuntu, Debian or Fedora ISO. URLs are downloaded to ~/Downloads first. VirtualBox installs the OS by itself (unattended) with `account`. Only used when the VM is created.'),
    unattended: z
      .boolean()
      .optional()
      .describe('Install the OS from `iso` without any clicks, with `account`. Defaults to true. Set it to false for an installer VirtualBox can\'t automate: the VM then boots the ISO and you install in the window. Only used when the VM is created.'),
    importFrom: z
      .string()
      .optional()
      .describe('A ready-made appliance (.ova) to import instead of installing an OS, as a path or an https URL. Only used when the VM is created.'),
    osType: z
      .string()
      .regex(/^\w+$/)
      .optional()
      .describe('VirtualBox\'s OS type, e.g. "Ubuntu_64" or "Fedora_64" (`VBoxManage list ostypes`), which picks the virtual hardware. Detected from the ISO when left out. Only used when the VM is created.'),
    account: z
      .object({
        username: z.string().regex(/^[a-z_][\w-]*$/).describe('User name, e.g. "dev".'),
        password: z.string().min(1).describe('Password of the user. It is also the root or administrator password.'),
        fullName: z.string().optional().describe('Full name of the user. Defaults to the user name.'),
      })
      .optional()
      .describe('The account the unattended install creates. Needed with `iso` unless `unattended` is false. Only used when the VM is created.'),
    installAdditions: z
      .boolean()
      .optional()
      .describe('Install the Guest Additions during the unattended install: a window that resizes with VirtualBox, shared clipboard and shared folders. Defaults to true. Only used when the VM is created.'),
    memory: z
      .number()
      .int()
      .min(256)
      .optional()
      .describe('Memory in MB, e.g. 8192 for 8 GB. Defaults to 4096. Changing it needs the VM shut down.'),
    cpus: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe('Number of CPUs. Defaults to 2. Changing it needs the VM shut down.'),
    diskSize: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe('Size of the disk in GB. Defaults to 32. It can grow later (with the VM shut down) but never shrink.'),
    sshPort: z
      .number()
      .int()
      .min(1024)
      .max(65_535)
      .optional()
      .describe('Forward this port on your machine (127.0.0.1) to the VM\'s SSH port 22, e.g. 2222 for `ssh -p 2222 dev@localhost`. The VM needs an SSH server.'),
    running: z
      .boolean()
      .optional()
      .describe('true starts the VM (and keeps it started on every apply), false shuts it down. Leave it out to leave the VM as it is. New VMs are started unless this is false.'),
    startType: z
      .enum(['gui', 'headless'])
      .optional()
      .describe('"gui" (default) starts the VM in a VirtualBox window, "headless" in the background. Used whenever Codify starts the VM.'),
  })
  .superRefine((config, ctx) => {
    if (config.iso && config.importFrom) {
      ctx.addIssue({ code: 'custom', path: ['importFrom'], message: 'Give either iso (install an OS) or importFrom (import an appliance), not both' });
    }

    const unattended = Boolean(config.iso) && config.unattended !== false;
    if (unattended && !config.account) {
      ctx.addIssue({ code: 'custom', path: ['account'], message: 'The unattended install needs an account (username and password). Set unattended to false to install by hand.' });
    }

    for (const key of ['account', 'installAdditions'] as const) {
      if (config[key] !== undefined && !unattended) {
        ctx.addIssue({ code: 'custom', path: [key], message: `${key} only applies to an unattended install from iso` });
      }
    }
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/virtualbox/virtualbox-vm/README.md' })
  .describe('Creates a VirtualBox virtual machine: installs Linux or Windows from an ISO without any clicks (unattended), imports an .ova appliance, or makes an empty VM. Sets its memory, CPUs, disk size and an SSH port forward, and starts it in a window or headless. Rules: iso or importFrom, not both; an unattended install needs account.');

export type VirtualBoxVmConfig = z.infer<typeof schema>;

const defaultConfig: Partial<VirtualBoxVmConfig> = {
  vmName: '<Replace me here!>',
  memory: 4096,
  cpus: 2,
  diskSize: 32,
};

const exampleUnattended: ExampleConfig = {
  title: 'Ubuntu Desktop that installs itself',
  description: 'Download Ubuntu Desktop and install it in a new VM without any clicks, with your account, the Guest Additions and SSH on localhost:2222.',
  configs: [
    { type: 'virtualbox' },
    {
      type: 'virtualbox-vm',
      vmName: 'Ubuntu',
      iso: 'https://releases.ubuntu.com/26.04/ubuntu-26.04.1-desktop-amd64.iso',
      account: { username: 'dev', password: '${{ secrets.user.VM_PASSWORD }}', fullName: 'Developer' },
      memory: 8192,
      cpus: 4,
      diskSize: 64,
      sshPort: 2222,
    },
  ],
};

const exampleImport: ExampleConfig = {
  title: 'VM from an appliance',
  description: 'Import an .ova appliance someone shared, give it more memory and run it in the background.',
  configs: [{
    type: 'virtualbox-vm',
    vmName: 'Team dev box',
    importFrom: '~/Downloads/dev-box.ova',
    memory: 8192,
    cpus: 4,
    startType: 'headless',
  }],
};

export class VirtualBoxVmResource extends Resource<VirtualBoxVmConfig> {
  /** Plans whose changes were all applied by the first modify() call */
  private readonly modifiedPlans = new WeakSet<object>();

  getSettings(): ResourceSettings<VirtualBoxVmConfig> {
    return {
      id: 'virtualbox-vm',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: ['virtualbox'],
      dependencies: ['virtualbox'],
      schema,
      parameterSettings: {
        memory: { type: 'number', canModify: true, primary: true },
        cpus: { type: 'number', canModify: true, primary: true },
        diskSize: { type: 'number', canModify: true, primary: true },
        sshPort: { type: 'number', canModify: true },
        running: { type: 'boolean', canModify: true },
        startType: { setting: true },
        // Only used when the VM is created: changing them never recreates (and so deletes) the VM
        iso: { setting: true, primary: true },
        unattended: { setting: true },
        importFrom: { setting: true },
        osType: { setting: true },
        account: { setting: true },
        installAdditions: { setting: true },
        'account.password': { isSensitive: true },
      },
      allowMultiple: {
        identifyingParameters: ['vmName'],
        async findAllParameters() {
          return (await listVms()).map((vmName) => ({ vmName }));
        },
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['vbox', 'vboxmanage', 'virtual-machine', 'vm', 'unattended', 'ova', 'ubuntu', 'debian', 'fedora', 'windows', 'iso'],
        homepage: 'https://www.virtualbox.org/manual/topics/vboxmanage.html',
        alternatives: ['utm-vm', 'libvirt-vm'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleUnattended,
          example2: exampleImport,
        },
      },
    };
  }

  async refresh(parameters: Partial<VirtualBoxVmConfig>): Promise<Partial<VirtualBoxVmConfig> | null> {
    const { vmName: name } = parameters;
    if (!name) {
      return null;
    }

    const info = await readVm(name);
    if (!info) {
      return null; // VirtualBox isn't installed or there is no VM with this name
    }

    return {
      vmName: name,
      memory: Number(info.memory) || undefined,
      cpus: Number(info.cpus) || undefined,
      diskSize: await readDiskSize(info),
      sshPort: parseSshPort(info),
      running: isRunningState(info.VMState),
    };
  }

  async create(plan: CreatePlan<VirtualBoxVmConfig>): Promise<void> {
    const config = plan.desiredConfig;

    await (config.importFrom ? importVm(config) : createVm(config));

    if (config.sshPort) {
      await vboxManage(`modifyvm ${shellArg(config.vmName)} --natpf1 ${shellArg(sshRule(config.sshPort))}`);
    }

    if (config.running !== false) {
      await startVm(config.vmName, config.startType);
    }
  }

  async modify(_pc: ParameterChange<VirtualBoxVmConfig>, plan: ModifyPlan<VirtualBoxVmConfig>): Promise<void> {
    // Hardware only changes while the VM is off, so every change is applied by the first call: stop, change, start
    if (this.modifiedPlans.has(plan)) {
      return;
    }

    this.modifiedPlans.add(plan);

    const { vmName: name, running } = plan.desiredConfig;
    const current = plan.currentConfig;
    const changes = plan.changeSet.parameterChanges;
    const changed = new Set(changes
      .filter((c) => c.operation === ParameterOperation.ADD || c.operation === ParameterOperation.MODIFY)
      .map((c) => c.name));
    const hardware = HARDWARE_PARAMETERS.filter((p) => changed.has(p) && plan.desiredConfig[p] !== undefined);
    let isRunning = Boolean(current.running);

    if (hardware.length > 0 && isRunning && running !== false) {
      throw new Error(`Shut down the "${name}" VM to change its ${hardware.join(', ')}, or set "running": false. Codify doesn't turn off a VM you may be using.`);
    }

    if (isRunning && running === false) {
      await shutDown(name);
      isRunning = false;
    }

    if (changed.has('memory') || changed.has('cpus')) {
      const args = [
        ...(changed.has('memory') && plan.desiredConfig.memory ? [`--memory ${plan.desiredConfig.memory}`] : []),
        ...(changed.has('cpus') && plan.desiredConfig.cpus ? [`--cpus ${plan.desiredConfig.cpus}`] : []),
      ];
      await vboxManage(`modifyvm ${shellArg(name)} ${args.join(' ')}`);
    }

    if (changed.has('diskSize') && plan.desiredConfig.diskSize) {
      await growDisk(name, plan.desiredConfig.diskSize, current.diskSize);
    }

    const sshChanged = changes.some((c) => c.name === 'sshPort' && c.operation !== ParameterOperation.NOOP);
    if (sshChanged) {
      await setSshPort(name, plan.desiredConfig.sshPort, isRunning);
    }

    if (running && !isRunning) {
      await startVm(name, plan.desiredConfig.startType);
    }
  }

  async destroy(plan: DestroyPlan<VirtualBoxVmConfig>): Promise<void> {
    const { vmName: name } = plan.currentConfig;

    const info = await readVm(name);
    if (isRunningState(info?.VMState)) {
      await vboxManage(`controlvm ${shellArg(name)} poweroff`, { safe: true });
      await waitUntil(name, (state) => !isRunningState(state), 30_000);
    }

    // Deletes the VM's folder and its disks. ISOs downloaded to ~/Downloads stay.
    await vboxManage(`unregistervm ${shellArg(name)} --delete`);
  }
}

async function readVm(name: string): Promise<Record<string, string> | null> {
  const { data, status } = await vboxManage(`showvminfo ${shellArg(name)} --machinereadable`, { safe: true });
  return status === SpawnStatus.SUCCESS ? parseMachineReadable(data) : null;
}

/** Size of the VM's first disk, in GB */
async function readDiskSize(info: Record<string, string>): Promise<number | undefined> {
  const disk = primaryDisk(info);
  if (!disk) {
    return undefined;
  }

  const { data, status } = await vboxManage(`showmediuminfo disk ${shellArg(disk)}`, { safe: true });
  const mib = status === SpawnStatus.SUCCESS ? parseCapacityMiB(data) : undefined;
  return mib === undefined ? undefined : Math.round(mib / 1024);
}

async function createVm(config: VirtualBoxVmConfig): Promise<void> {
  const arm = await Utils.isArmArch();
  const unattended = Boolean(config.iso) && config.unattended !== false;
  const iso = config.iso ? await resolveFile(config.iso) : undefined;

  const osType = config.osType
    ?? (iso ? await detectOsType(iso) : undefined)
    ?? (arm ? 'Linux_arm64' : 'Linux_64');
  if (unattended && !config.osType && osType.startsWith('Linux_')) {
    throw new Error(`VirtualBox doesn't recognize the OS in ${config.iso}, so it can't install it unattended. Set osType (\`VBoxManage list ostypes\`), or set unattended to false to install by hand.`);
  }

  const name = shellArg(config.vmName);
  await vboxManage(`createvm --name ${name} --platform-architecture=${arm ? 'arm' : 'x86'} --ostype ${shellArg(osType)} --register --default`);

  try {
    await vboxManage(`modifyvm ${name} --memory ${config.memory ?? DEFAULT_MEMORY} --cpus ${config.cpus ?? DEFAULT_CPUS}`);

    // The disk goes next to the VM's settings file, so unregistervm --delete removes it with the VM
    const info = await readVm(config.vmName);
    const folder = path.dirname(info?.CfgFile ?? path.join(os.homedir(), 'VirtualBox VMs', config.vmName, 'vm.vbox'));
    const disk = path.join(folder, `${config.vmName}.vdi`);
    const { disk: diskSlot, dvd: dvdSlot } = storageLayout(arm);

    await vboxManage(`createmedium disk --filename ${shellArg(disk)} --size ${(config.diskSize ?? DEFAULT_DISK_SIZE) * 1024} --format VDI`);
    await vboxManage(`storageattach ${name} --storagectl ${diskSlot.controller} --port ${diskSlot.port} --device ${diskSlot.device} --type hdd --medium ${shellArg(disk)}`);
    await vboxManage(`storageattach ${name} --storagectl ${dvdSlot.controller} --port ${dvdSlot.port} --device ${dvdSlot.device} --type dvddrive --medium ${iso ? shellArg(iso) : 'emptydrive'}`);

    if (unattended) {
      await installUnattended(config, iso!);
    }
  } catch (error) {
    // A half made VM would block the next apply (its name is taken): remove it, and its disk
    await vboxManage(`unregistervm ${name} --delete`, { safe: true });
    throw error;
  }
}

async function installUnattended(config: VirtualBoxVmConfig, iso: string): Promise<void> {
  const account = config.account!;
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-virtualbox-'));
  try {
    // From a file, so the password isn't on a command line other users can see
    const passwordFile = path.join(temporaryDir, 'password');
    await fs.writeFile(passwordFile, account.password, { mode: 0o600 });

    const args = [
      `--iso=${shellArg(iso)}`,
      `--user=${shellArg(account.username)}`,
      `--user-password-file=${shellArg(passwordFile)}`,
      `--admin-password-file=${shellArg(passwordFile)}`,
      `--full-user-name=${shellArg(account.fullName ?? account.username)}`,
      `--hostname=${shellArg(`${guestHostname(config.vmName)}.local`)}`,
      config.installAdditions === false ? '--no-install-additions' : '--install-additions',
    ];
    await vboxManage(`unattended install ${shellArg(config.vmName)} ${args.join(' ')}`);
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }

  if (config.running === false) {
    Utils.log(`${config.vmName} installs its OS the first time it starts.`);
  }
}

async function importVm(config: VirtualBoxVmConfig): Promise<void> {
  const appliance = await resolveFile(config.importFrom!);
  const args = [
    '--vsys 0',
    `--vmname ${shellArg(config.vmName)}`,
    ...(config.memory ? [`--memory ${config.memory}`] : []),
    ...(config.cpus ? [`--cpus ${config.cpus}`] : []),
  ];
  await vboxManage(`import ${shellArg(appliance)} ${args.join(' ')}`);

  const info = await readVm(config.vmName);
  const size = info ? await readDiskSize(info) : undefined;
  if (config.diskSize && size !== undefined && config.diskSize > size) {
    await growDisk(config.vmName, config.diskSize, size);
  }
}

/** VirtualBox's guess at the OS in an installer ISO */
async function detectOsType(iso: string): Promise<string | undefined> {
  const { data, status } = await vboxManage(`unattended detect --iso=${shellArg(iso)} --machine-readable`, { safe: true });
  return status === SpawnStatus.SUCCESS ? parseDetectedOsType(data) : undefined;
}

/** A path, or a URL downloaded to ~/Downloads (kept, and reused on the next run) */
async function resolveFile(source: string): Promise<string> {
  if (!/^https?:\/\//i.test(source)) {
    const file = path.resolve(untildify(source));
    if (!(await FileUtils.fileExists(file))) {
      throw new Error(`${file} doesn't exist.`);
    }

    return file;
  }

  const name = path.posix.basename(new URL(source).pathname);
  if (!name || !/^[\w.+-]+$/.test(name)) {
    throw new Error(`Can't tell the file name of ${source}. Download it yourself and give its path instead.`);
  }

  const file = path.join(DOWNLOADS_DIR, name);
  if (!(await FileUtils.fileExists(file))) {
    await downloadFile(source, file);
    Utils.log(`Downloaded ${source} to ${file}.`);
  }

  return file;
}

async function growDisk(name: string, size: number, previous: number | undefined): Promise<void> {
  if (previous !== undefined && size < previous) {
    throw new Error(`The disk of ${name} is ${previous} GB and can't shrink to ${size} GB. Set diskSize to ${previous} or more.`);
  }

  const disk = primaryDisk((await readVm(name)) ?? {});
  if (!disk) {
    throw new Error(`${name} has no disk to resize.`);
  }

  await vboxManage(`modifymedium disk ${shellArg(disk)} --resize ${size * 1024}`);
  Utils.log(`Grew the disk of ${name} to ${size} GB. Grow its partition inside the VM to use the new space.`);
}

/** NAT rules change with modifyvm while the VM is off, controlvm while it runs */
async function setSshPort(name: string, port: number | undefined, running: boolean): Promise<void> {
  const command = running ? `controlvm ${shellArg(name)} natpf1` : `modifyvm ${shellArg(name)} --natpf1`;
  await vboxManage(`${command} delete ${SSH_RULE}`, { safe: true }); // Fails when there is no rule yet
  if (port) {
    await vboxManage(`${command} ${shellArg(sshRule(port))}`);
  }
}

async function startVm(name: string, startType?: 'gui' | 'headless'): Promise<void> {
  let type = startType ?? 'gui';
  if (type === 'gui' && Utils.isLinux() && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    Utils.log(`There is no desktop session to open the ${name} window in, so it starts headless.`);
    type = 'headless';
  }

  await vboxManage(`startvm ${shellArg(name)} --type ${type}`);
}

/** Asks the guest to shut down (the power button) and waits until it is off */
async function shutDown(name: string): Promise<void> {
  await vboxManage(`controlvm ${shellArg(name)} acpipowerbutton`);
  if (!(await waitUntil(name, (state) => !isRunningState(state), SHUTDOWN_WAIT_MS))) {
    throw new Error(`${name} didn't shut down within 2 minutes. Shut it down from inside the VM, or turn it off with \`VBoxManage controlvm "${name}" poweroff\`, then apply again.`);
  }
}

async function waitUntil(name: string, condition: (state?: string) => boolean, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (condition((await readVm(name))?.VMState)) {
      return true;
    }

    await new Promise((resolve) => {
      setTimeout(resolve, 2000);
    });
  }

  return false;
}
