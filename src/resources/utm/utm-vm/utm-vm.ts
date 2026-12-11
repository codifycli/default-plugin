import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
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

import {
  AutomationTarget,
  ensureAutomationPermission,
  forgetAutomationPermission,
  isNotAuthorizedError,
} from '../../../utils/automation-permission.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { UTM_APP_PATH } from '../utm.js';
import {
  MacOSAccount,
  buildAttachIsoScript,
  buildCreateScript,
  buildDeleteScript,
  buildExportScript,
  buildImportScript,
  buildInstallGuestToolsScript,
  buildInstallMacOSScript,
  buildReadScript,
  buildStartScript,
  buildStopScript,
  buildUpdateScript,
  buildWaitForVmScript,
  defaultArchitecture,
  diskImageSizeMiB,
  fileNameFromUrl,
  isDiskImageName,
  isUrl,
  PlistEdit,
  guestConfigEdits,
  parseVmState,
  vmBundleName,
} from './applescript.js';

const RUNNING_STATUSES = new Set(['started', 'starting', 'resuming']);
const HARDWARE_PARAMETERS = ['memory', 'cpuCores', 'diskSize'] as const;
const DOWNLOADS_DIR = path.join(os.homedir(), 'Downloads');

const schema = z
  .object({
    vmName: z
      .string()
      .min(1)
      .describe('Name of the virtual machine in UTM, e.g. "Ubuntu". It identifies the VM, so renaming it creates a new one.'),
    guestOs: z
      .enum(['linux', 'macOS', 'windows'])
      .optional()
      .describe('Operating system to install: "linux" (default) boots the installer in `iso` (Arch, Ubuntu, Debian, Fedora...), "windows" boots the Windows installer in `iso` with QEMU, a TPM and UTM\'s drivers, "macOS" installs macOS from `ipsw` without any clicks (Apple silicon only). Only used when the VM is created.'),
    backend: z
      .enum(['apple', 'qemu'])
      .optional()
      .describe('"apple" (default for Linux and macOS) uses Apple Virtualization: fast, and runs guests built for your Mac\'s CPU. "qemu" (default for Windows) can also emulate another architecture (e.g. x86_64 Linux on Apple silicon), more slowly. macOS guests need "apple", Windows guests "qemu". Only used when the VM is created.'),
    architecture: z
      .string()
      .regex(/^[\w-]+$/)
      .optional()
      .describe('CPU architecture of a QEMU VM, e.g. "aarch64" or "x86_64". Defaults to your Mac\'s. Only used when the VM is created.'),
    iso: z
      .string()
      .optional()
      .describe('Installer ISO for a Linux or Windows VM, as a path or an https URL. URLs are downloaded to ~/Downloads first. Attached as a removable drive, so the VM boots the installer. Required for Windows: on Apple silicon use the Windows 11 for Arm ISO from microsoft.com/software-download/windows11arm64. Only used when the VM is created.'),
    ipsw: z
      .string()
      .optional()
      .describe('macOS restore image (.ipsw) for a macOS VM, as a path or an https URL. Leave it out to let UTM download the latest macOS your Mac supports. Only used when the VM is created.'),
    importFrom: z
      .string()
      .optional()
      .describe('A ready-made VM to import instead of installing one: a .utm bundle or a .zip holding one, as a path or an https URL. UTM copies it into its own storage and Codify renames it to `vmName`. Only used when the VM is created.'),
    memory: z
      .number()
      .int()
      .min(512)
      .optional()
      .describe('Memory in MiB, e.g. 8192 for 8 GB. Defaults to UTM\'s default, and to 4096 for Windows, which needs at least that. Changing it needs the VM shut down.'),
    cpuCores: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe('Number of CPU cores. Defaults to UTM\'s default. Changing it needs the VM shut down.'),
    diskSize: z
      .number()
      .int()
      .min(8)
      .optional()
      .describe('Size of the main disk in GB. Defaults to 64 for Linux and Windows and 128 for macOS. Disks of QEMU VMs can grow later (never shrink); for Apple Virtualization VMs it is only used when the VM is created.'),
    storageDirectory: z
      .string()
      .optional()
      .describe('Folder to keep the VM in, e.g. "/Volumes/External/VMs", for when your main disk is too small. Codify creates the VM there as `<vmName>.utm` and adds it to UTM, and installers downloaded from a URL are saved there too. Leave it out (or empty) to use UTM\'s own storage on the main disk. Only used when the VM is created.'),
    running: z
      .boolean()
      .optional()
      .describe('true starts the VM (and keeps it started on every apply), false shuts it down. Leave it out to leave the VM as it is.'),
    macosAccount: z
      .object({
        username: z.string().regex(/^[a-z_][\w-]*$/).describe('Short name of the account, e.g. "admin".'),
        password: z.string().min(1).describe('Password of the account.'),
        fullName: z.string().optional().describe('Full name of the account. Defaults to the username.'),
        autoLogin: z.boolean().optional().describe('Log in to the account automatically when the VM starts.'),
        remoteLogin: z.boolean().optional().describe('Turn on Remote Login (SSH) in the VM.'),
      })
      .optional()
      .describe('Account to create in a new macOS VM so it skips Setup Assistant. Codify starts the VM right after installing macOS to create it. Needs macOS 27 or later on your Mac and in the VM. Only used when the VM is created.'),
  })
  .superRefine((config, ctx) => {
    const isMacOS = config.guestOs === 'macOS';
    const isWindows = config.guestOs === 'windows';
    if (isMacOS && config.backend === 'qemu') {
      ctx.addIssue({ code: 'custom', path: ['backend'], message: 'macOS VMs need the apple backend' });
    }

    if (isWindows && config.backend === 'apple') {
      ctx.addIssue({ code: 'custom', path: ['backend'], message: 'Windows VMs need the qemu backend: Apple Virtualization can\'t run Windows' });
    }

    if (isWindows && !config.iso) {
      ctx.addIssue({ code: 'custom', path: ['iso'], message: 'Windows VMs need the Windows installer ISO in iso' });
    }

    const isQemu = config.backend === 'qemu' || (isWindows && config.backend === undefined);
    if (config.architecture && !isQemu) {
      ctx.addIssue({ code: 'custom', path: ['architecture'], message: 'architecture only applies to QEMU VMs (backend "qemu", or a Windows VM)' });
    }

    if (config.iso && isMacOS) {
      ctx.addIssue({ code: 'custom', path: ['iso'], message: 'iso is for Linux and Windows VMs. Use ipsw for macOS' });
    }

    for (const key of ['ipsw', 'macosAccount'] as const) {
      if (config[key] && !isMacOS) {
        ctx.addIssue({ code: 'custom', path: [key], message: `${key} only applies when guestOs is "macOS"` });
      }
    }

    if (config.importFrom && (config.iso || config.ipsw || config.macosAccount || config.guestOs || config.backend || config.architecture)) {
      ctx.addIssue({ code: 'custom', path: ['importFrom'], message: 'An imported VM brings its own OS and settings: leave out guestOs, backend, architecture, iso, ipsw and macosAccount' });
    }

    if (config.macosAccount && config.running === false) {
      ctx.addIssue({ code: 'custom', path: ['running'], message: 'The macOS account is created on the first start, so the VM can\'t stay shut down' });
    }
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/utm/utm-vm/README.md' })
  .describe('Creates a UTM virtual machine on a Mac: installs macOS from an IPSW without any clicks, boots a Linux (Ubuntu, Arch, Debian...) or Windows 11 installer ISO, or imports a ready-made .utm. Sets its memory, CPU cores and disk size and can start or stop it. Rules: macOS VMs need the apple backend and Windows VMs the qemu backend; iso is for Linux and Windows (required for Windows), ipsw and macosAccount for macOS; importFrom can\'t be combined with the install options. macOS only.');

export type UtmVmConfig = z.infer<typeof schema>;

const defaultConfig: Partial<UtmVmConfig> = {
  vmName: '<Replace me here!>',
  guestOs: 'linux',
  memory: 4096,
  cpuCores: 4,
  diskSize: 64,
};

const exampleUbuntu: ExampleConfig = {
  title: 'Ubuntu Desktop VM',
  description: 'Create an Ubuntu Desktop VM with Apple Virtualization and start it with the installer attached, so you can click through the Ubuntu setup.',
  configs: [
    { type: 'utm', os: ['macOS'] },
    {
      type: 'utm-vm',
      vmName: 'Ubuntu',
      iso: 'https://cdimage.ubuntu.com/releases/26.04/release/ubuntu-26.04.1-desktop-arm64.iso',
      memory: 8192,
      cpuCores: 4,
      diskSize: 64,
      running: true,
      os: ['macOS'],
    },
  ],
};

const exampleMacOS: ExampleConfig = {
  title: 'macOS VM with no clicks',
  description: 'Download the latest macOS your Mac supports, install it in a new VM and create an account with SSH turned on, without touching Setup Assistant.',
  configs: [
    { type: 'utm', os: ['macOS'] },
    {
      type: 'utm-vm',
      vmName: 'macOS sandbox',
      guestOs: 'macOS',
      memory: 8192,
      cpuCores: 4,
      diskSize: 128,
      running: true,
      macosAccount: {
        username: 'admin',
        password: '<Replace me here!>',
        autoLogin: true,
        remoteLogin: true,
      },
      os: ['macOS'],
    },
  ],
};

export class UtmVmResource extends Resource<UtmVmConfig> {
  /** Plans whose changes were all applied by the first modify() call */
  private readonly modifiedPlans = new WeakSet<object>();

  getSettings(): ResourceSettings<UtmVmConfig> {
    return {
      id: 'utm-vm',
      operatingSystems: [OS.Darwin],
      requires: ['utm'],
      dependencies: ['utm'],
      schema,
      parameterSettings: {
        memory: { canModify: true, primary: true },
        cpuCores: { canModify: true, primary: true },
        diskSize: { canModify: true, primary: true },
        running: { canModify: true },
        // Only used when the VM is created: changing them never recreates (and so deletes) the VM
        guestOs: { setting: true, primary: true },
        backend: { setting: true },
        architecture: { setting: true },
        iso: { setting: true, primary: true },
        ipsw: { setting: true },
        importFrom: { setting: true },
        macosAccount: { setting: true },
        storageDirectory: { type: 'directory', setting: true },
        'macosAccount.password': { isSensitive: true },
      },
      allowMultiple: {
        identifyingParameters: ['vmName'],
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['virtual-machine', 'vm', 'qemu', 'virtualization', 'ubuntu', 'arch', 'linux', 'windows', 'windows-11', 'macos', 'ipsw', 'iso'],
        homepage: 'https://docs.getutm.app/scripting/scripting/',
        alternatives: ['tart-vm'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleUbuntu,
          example2: exampleMacOS,
        },
      },
    };
  }

  async refresh(parameters: Partial<UtmVmConfig>): Promise<Partial<UtmVmConfig> | null> {
    if (!parameters.vmName || !(await exists(UTM_APP_PATH))) {
      return null;
    }

    // Fails rather than returning null: a VM that couldn't be read would otherwise be planned (and created) again
    const { data } = await runAppleScript(buildReadScript(parameters.vmName));
    const state = parseVmState(data);
    if (!state) {
      return null;
    }

    const result: Partial<UtmVmConfig> = {
      vmName: parameters.vmName,
      memory: state.memory,
      cpuCores: state.cpuCores,
      running: RUNNING_STATUSES.has(state.status),
    };

    // Apple Virtualization disks can't be resized through UTM, so their size is only used when creating
    result.diskSize = state.backend === 'qemu' && state.file
      ? (await readDiskSizeGiB(state.file)) ?? parameters.diskSize
      : parameters.diskSize;

    return result;
  }

  async create(plan: CreatePlan<UtmVmConfig>): Promise<void> {
    const config = plan.desiredConfig;
    const storage = await prepareStorage(config);

    await (config.importFrom ? this.importVm(config, storage) : this.installVm(config, storage));

    if (config.macosAccount) {
      Utils.log(`Starting ${config.vmName} to create the "${config.macosAccount.username}" account.`);
      await startVm(config.vmName, config.macosAccount as MacOSAccount);
    } else if (config.running) {
      await startVm(config.vmName);
    }
  }

  async modify(_pc: ParameterChange<UtmVmConfig>, plan: ModifyPlan<UtmVmConfig>): Promise<void> {
    // Hardware can only change while the VM is stopped, so every change is applied in one go, in order: stop, update,
    // start. Later modify() calls for the same plan have nothing left to do.
    if (this.modifiedPlans.has(plan)) {
      return;
    }

    this.modifiedPlans.add(plan);

    const { vmName: name, running } = plan.desiredConfig;
    const changed = new Set(plan.changeSet.parameterChanges
      .filter((c) => c.operation === ParameterOperation.ADD || c.operation === ParameterOperation.MODIFY)
      .map((c) => c.name));
    const hardware = HARDWARE_PARAMETERS.filter((p) => changed.has(p) && plan.desiredConfig[p] !== undefined);

    if (hardware.length > 0) {
      if (plan.currentConfig.running) {
        if (running !== false) {
          throw new Error(`Shut down the "${name}" VM to change its ${hardware.join(', ')}, or set "running": false. Codify doesn't turn off a VM you may be using.`);
        }

        await runAppleScript(buildStopScript(name));
      }

      await runAppleScript(buildUpdateScript(name, {
        memory: hardware.includes('memory') ? plan.desiredConfig.memory : undefined,
        cpuCores: hardware.includes('cpuCores') ? plan.desiredConfig.cpuCores : undefined,
        diskSizeMiB: hardware.includes('diskSize') ? plan.desiredConfig.diskSize! * 1024 : undefined,
      }));
    }

    if (changed.has('running') && running !== undefined && running !== plan.currentConfig.running) {
      await (running ? startVm(name) : runAppleScript(buildStopScript(name)));
    } else if (hardware.length > 0 && plan.currentConfig.running && running) {
      await startVm(name);
    }
  }

  async destroy(plan: DestroyPlan<UtmVmConfig>): Promise<void> {
    const { vmName: name } = plan.currentConfig;
    await runAppleScript(buildStopScript(name, { force: true }));
    await runAppleScript(buildDeleteScript(name));
  }

  private async installVm(config: UtmVmConfig, storage: null | string): Promise<void> {
    const guestOs = config.guestOs ?? 'linux';
    const isWindows = guestOs === 'windows';
    const backend = config.backend ?? (isWindows ? 'qemu' : 'apple');
    const isArm = await Utils.isArmArch();

    if (guestOs === 'macOS' && !isArm) {
      throw new Error('macOS virtual machines need a Mac with Apple silicon.');
    }

    const isoPath = config.iso ? await resolveInstaller(config.iso, isWindows ? 'windows.iso' : 'linux.iso', storage) : undefined;
    const ipswPath = config.ipsw ? await resolveInstaller(config.ipsw, 'macos.ipsw', storage) : undefined;

    await runAppleScript(buildCreateScript({
      name: config.vmName,
      guestOs,
      backend,
      architecture: backend === 'qemu' ? config.architecture ?? defaultArchitecture(isArm) : undefined,
      memory: config.memory ?? (isWindows ? 4096 : undefined),
      cpuCores: config.cpuCores,
      diskSizeMiB: (config.diskSize ?? (guestOs === 'macOS' ? 128 : 64)) * 1024,
      isoPath,
      ipswPath,
    }));

    // The new disk is sparse and nearly empty, so taking the VM out of UTM to edit or move it is quick. When that
    // fails, the half made VM is removed so the next apply starts over.
    const edits = guestConfigEdits(guestOs, backend);
    if (storage || edits.length > 0) {
      try {
        await rebuildVm(config.vmName, edits, storage);
        if (isoPath) {
          await runAppleScript(buildAttachIsoScript(config.vmName, isoPath));
        }
      } catch (error) {
        await runAppleScript(buildDeleteScript(config.vmName)).catch(() => {});
        if (storage) {
          await fs.rm(path.join(storage, vmBundleName(config.vmName)), { recursive: true, force: true });
        }

        throw error;
      }
    }

    if (isWindows) {
      // UTM downloads the tools (about 100 MB) once and reuses them. Without them Windows still installs, with no
      // network until the drivers are there, so a failed download doesn't fail the VM
      try {
        await runAppleScript(buildInstallGuestToolsScript(config.vmName));
      } catch (error) {
        Utils.log(`Couldn't add UTM's guest tools (the drivers for Windows) to the "${config.vmName}" VM: ${(error as Error).message.split('\n').at(-1)}. In UTM, choose the VM's CD/DVD menu > Install Windows Guest Support Tools.`);
      }
    }

    if (guestOs === 'macOS') {
      if (!ipswPath) {
        Utils.log('UTM is downloading the latest macOS restore image your Mac supports (about 15 GB).');
      }

      await runAppleScript(buildInstallMacOSScript(config.vmName));
    }
  }

  private async importVm(config: UtmVmConfig, storage: null | string): Promise<void> {
    // Download and unzip next to where the VM ends up, so a big VM never lands on the main disk
    const temporaryDir = await fs.mkdtemp(path.join(storage ?? os.tmpdir(), '.codify-utm-'));
    try {
      let source = isUrl(config.importFrom!) ? config.importFrom! : path.resolve(untildify(config.importFrom!));
      if (isUrl(source)) {
        const file = path.join(temporaryDir, fileNameFromUrl(source, 'vm.zip'));
        await getPty().spawn(`curl -fL --retry 3 -o ${shellArg(file)} ${shellArg(source)}`);
        source = file;
      }

      if (/\.zip$/i.test(source)) {
        const extracted = path.join(temporaryDir, 'extracted');
        await getPty().spawn(`ditto -x -k ${shellArg(source)} ${shellArg(extracted)}`);
        source = await findUtmBundle(extracted);
      }

      if (!source.endsWith('.utm') || !(await exists(source))) {
        throw new Error(`Unable to import ${config.importFrom}: expected a .utm bundle or a .zip holding one.`);
      }

      if (storage) {
        // Name the bundle and the VM, then let UTM open it where it is (a shortcut in its list) instead of copying it
        const bundle = path.join(storage, vmBundleName(config.vmName));
        await (source.startsWith(temporaryDir + path.sep)
          ? fs.rename(source, bundle)
          // A bundle of yours is copied: Codify never moves your files
          : getPty().spawn(`ditto ${shellArg(source)} ${shellArg(bundle)}`));
        await getPty().spawn(`plutil -replace Information.Name -string ${shellArg(config.vmName)} ${shellArg(path.join(bundle, 'config.plist'))}`);
        await openInUtm(config.vmName, bundle);
      } else {
        // UTM copies the bundle into its own storage, so the temporary files can go
        await runAppleScript(buildImportScript(source, config.vmName));
      }
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }

    if (config.memory !== undefined || config.cpuCores !== undefined || config.diskSize !== undefined) {
      const { data } = await runAppleScript(buildReadScript(config.vmName));
      const state = parseVmState(data);
      const currentDisk = state?.backend === 'qemu' && state.file ? await readDiskSizeGiB(state.file) : null;

      await runAppleScript(buildUpdateScript(config.vmName, {
        memory: config.memory,
        cpuCores: config.cpuCores,
        // Only grow QEMU disks: UTM can't resize Apple Virtualization disks or shrink any
        diskSizeMiB: config.diskSize !== undefined && currentDisk !== null && config.diskSize > currentDisk
          ? config.diskSize * 1024
          : undefined,
      }));
    }
  }
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export const UTM_AUTOMATION: AutomationTarget = { appName: 'UTM', bundleId: 'com.utmapp.UTM', probe: 'count virtual machines' };

/**
 * Runs an AppleScript from a temporary file, so nothing in it is read by the shell. Throws when it fails.
 *
 * The first one checks that macOS lets the terminal control UTM: it waits for the user to answer macOS's dialog, or to
 * turn it on in System Settings after a refusal (ensureAutomationPermission).
 */
async function runAppleScript(script: string) {
  for (let attempt = 1; ; attempt++) {
    await ensureAutomationPermission(UTM_AUTOMATION, { onDenied: 'ask' });
    const result = await runOsascript(script);
    if (result.status === SpawnStatus.SUCCESS) {
      return result;
    }

    // Turned off since the check: check (and ask) again, once
    if (isNotAuthorizedError(result.data) && attempt === 1) {
      forgetAutomationPermission(UTM_AUTOMATION);
      continue;
    }

    throw new Error(`osascript failed while controlling UTM:\n${result.data.trim()}`);
  }
}

async function runOsascript(script: string) {
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-utm-'));
  const file = path.join(temporaryDir, 'script.applescript');
  try {
    await fs.writeFile(file, script, 'utf8');
    return await getPty().spawnSafe(`osascript ${shellArg(file)}`);
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}

/**
 * Takes a new, stopped VM out of UTM's storage to change it. UTM exports it (a sparse copy) to the storage folder, or
 * to a temporary one, and deletes the original. Codify edits its config.plist there (linuxConfigEdits: UTM's scripting
 * can't set those devices), then UTM opens it where it is (storage folder, a shortcut like a .utm opened from Finder)
 * or imports it back into its own storage. UTM never needs to report where the VM's files are, which older versions
 * can't.
 */
/**
 * Starts the VM and checks that it is still running a few seconds later. UTM accepts the start command even when the
 * VM stops right away (nothing to boot from, a disk it can't open), and only says why in its own window.
 */
async function startVm(name: string, account?: MacOSAccount): Promise<void> {
  await runAppleScript(buildStartScript(name, account));
  await new Promise((resolve) => setTimeout(resolve, 5000));

  const { data } = await runAppleScript(buildReadScript(name));
  const state = parseVmState(data);
  if (state && state.status === 'stopped') {
    throw new Error(`UTM started the "${name}" VM, but it stopped again right away. UTM's window for the VM says why.`);
  }
}

async function rebuildVm(name: string, edits: PlistEdit[], storage: null | string): Promise<void> {
  const temporaryDir = storage ? null : await fs.mkdtemp(path.join(os.tmpdir(), 'codify-utm-'));
  const bundle = path.join(storage ?? temporaryDir!, vmBundleName(name));
  try {
    await runAppleScript(buildExportScript(name, bundle));
    await runAppleScript(buildDeleteScript(name));

    const plist = path.join(bundle, 'config.plist');
    for (const [key, type, value] of edits) {
      await getPty().spawn(['plutil -replace', key, type, value, shellArg(plist)].filter(Boolean).join(' '));
    }

    if (storage) {
      await openInUtm(name, bundle);
      Utils.log(`Stored the "${name}" VM in ${bundle}.`);
    } else {
      await runAppleScript(buildImportScript(bundle, name));
    }
  } finally {
    if (temporaryDir) {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }
}

/**
 * Local path of an installer: a path as is, or a URL downloaded to ~/Downloads, or to the VM's storage folder when it
 * has one (kept for the next VM).
 */
async function resolveInstaller(value: string, fallbackName: string, storage: null | string): Promise<string> {
  if (!isUrl(value)) {
    const file = path.resolve(untildify(value));
    if (!(await exists(file))) {
      throw new Error(`Unable to find ${file}`);
    }

    return file;
  }

  const downloadsDir = storage ?? DOWNLOADS_DIR;
  const file = path.join(downloadsDir, fileNameFromUrl(value, fallbackName));
  if (await exists(file)) {
    Utils.log(`Using ${file}, downloaded before.`);
    return file;
  }

  await fs.mkdir(downloadsDir, { recursive: true });
  const partial = `${file}.download`;
  await getPty().spawn(`curl -fL --retry 3 -C - -o ${shellArg(partial)} ${shellArg(value)}`);
  await fs.rename(partial, file);
  Utils.log(`Downloaded ${value} to ${file}.`);
  return file;
}

/**
 * Absolute path of the storage folder, created if needed. null when the VM goes in UTM's own storage. Fails before
 * anything is downloaded when the drive isn't plugged in or the VM's bundle is already there.
 */
async function prepareStorage(config: UtmVmConfig): Promise<null | string> {
  if (!config.storageDirectory?.trim()) {
    return null;
  }

  const dir = path.resolve(untildify(config.storageDirectory.trim()));
  const volume = dir.match(/^\/Volumes\/[^/]+/)?.[0];
  if (volume && !(await exists(volume))) {
    throw new Error(`${volume} isn't mounted. Plug in the drive that should hold the "${config.vmName}" VM and apply again.`);
  }

  await fs.mkdir(dir, { recursive: true });
  const bundle = path.join(dir, vmBundleName(config.vmName));
  if (await exists(bundle)) {
    throw new Error(`${bundle} already exists. Open it in UTM to use that VM, or move it away to create a new one.`);
  }

  return dir;
}

/** Adds a .utm bundle to UTM's list where it is, and waits until UTM lists it under `name`. */
async function openInUtm(name: string, bundle: string): Promise<void> {
  await getPty().spawn(`open -a ${shellArg(UTM_APP_PATH)} ${shellArg(bundle)}`);
  await runAppleScript(buildWaitForVmScript(name));
}

async function findUtmBundle(dir: string): Promise<string> {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name.endsWith('.utm')) {
      return full;
    }

    if (entry.isDirectory() && entry.name !== '__MACOSX') {
      const nested = await findUtmBundle(full).catch(() => null);
      if (nested) {
        return nested;
      }
    }
  }

  throw new Error('The archive holds no .utm bundle.');
}

/** Size in GB of the largest disk image in a VM bundle. null when none can be read. */
async function readDiskSizeGiB(bundle: string): Promise<null | number> {
  const dataDir = path.join(bundle, 'Data');
  let largest: null | number = null;
  try {
    for (const name of (await fs.readdir(dataDir)).filter((n) => isDiskImageName(n))) {
      const file = path.join(dataDir, name);
      const handle = await fs.open(file, 'r');
      try {
        const header = new Uint8Array(32);
        await handle.read(header, 0, 32, 0);
        const size = diskImageSizeMiB(name, header, (await handle.stat()).size);
        if (size !== null && (largest === null || size > largest)) {
          largest = size;
        }
      } finally {
        await handle.close();
      }
    }
  } catch {
    return null;
  }

  return largest === null ? null : Math.round(largest / 1024);
}
