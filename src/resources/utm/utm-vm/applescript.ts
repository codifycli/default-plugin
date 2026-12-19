/**
 * AppleScript builders for UTM's scripting interface (https://docs.getutm.app/scripting/reference/). They are pure so
 * they can be unit tested: every value from a config goes through appleScriptString() or is an integer checked by the
 * schema.
 */

import { UTM_APP_PATH } from '../utm.js';

export type GuestOs = 'linux' | 'macOS' | 'windows';
export type Backend = 'apple' | 'qemu';

/** A double quoted AppleScript string literal. */
export function appleScriptString(value: string): string {
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', String.raw`\"`)}"`;
}

function integer(value: number, label: string): string {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a positive whole number, got ${value}`);
  }

  return String(value);
}

/**
 * Opens a tell block. UTM is addressed by its path, not its name: right after Homebrew installs it, Launch Services
 * may not know "UTM" yet, and AppleScript then compiles without UTM's dictionary ("make new virtual machine" fails
 * with "Expected end of line but found class name").
 */
export const TELL_UTM = `tell application ${appleScriptString(UTM_APP_PATH)}`;

function vmSpecifier(name: string): string {
  return `virtual machine named ${appleScriptString(name)}`;
}

export interface CreateVmOptions {
  architecture?: string;
  backend: Backend;
  cpuCores?: number;
  /** Primary disk size in MiB */
  diskSizeMiB: number;
  guestOs: GuestOs;
  /** Absolute path of an installer ISO, attached as a removable drive (Linux and Windows) */
  isoPath?: string;
  /** Absolute path of a macOS IPSW restore image. Omitted: UTM downloads the latest one this Mac supports */
  ipswPath?: string;
  /** Memory in MiB */
  memory?: number;
  name: string;
}

/** Creates the VM. Prints nothing. */
export function buildCreateScript(options: CreateVmOptions): string {
  const { backend, guestOs, name } = options;
  if (guestOs === 'macOS' && backend !== 'apple') {
    throw new Error('macOS guests need the apple backend (Apple Virtualization)');
  }

  if (guestOs === 'windows' && backend !== 'qemu') {
    throw new Error('Windows guests need the qemu backend: Apple Virtualization can\'t run Windows');
  }

  if (backend === 'qemu' && !options.architecture) {
    throw new Error('QEMU virtual machines need an architecture');
  }

  const configuration: string[] = [`name:${appleScriptString(name)}`];
  if (backend === 'qemu') {
    configuration.push(`architecture:${appleScriptString(options.architecture!)}`);
  }

  if (guestOs === 'macOS') {
    configuration.push('os:macOS');
    if (options.ipswPath) {
      configuration.push(`macRecoveryIpsw:(POSIX file ${appleScriptString(options.ipswPath)})`);
    }
  }

  if (options.memory !== undefined) {
    configuration.push(`memory:${integer(options.memory, 'memory')}`);
  }

  if (options.cpuCores !== undefined) {
    configuration.push(`cpu cores:${integer(options.cpuCores, 'cpuCores')}`);
  }

  const isWindows = guestOs === 'windows';
  if (isWindows) {
    // Like UTM's wizard for Windows 10 and later: a TPM (UTM also preloads the Secure Boot keys, which Windows 11
    // checks for) and a clock in local time, as Windows expects
    configuration.push('tpm:true', 'rtc local time:true');
  }

  const drives: string[] = [];
  if (options.isoPath && guestOs !== 'macOS') {
    drives.push(`{removable:true, source:(POSIX file ${appleScriptString(options.isoPath)})}`);
  }

  // Windows for ARM has a driver for NVMe disks but not for the default VirtIO ones, so its installer would find no disk
  const diskInterface = isWindows && options.architecture === 'aarch64' ? ', interface:NVMe' : '';
  drives.push(`{guest size:${integer(options.diskSizeMiB, 'diskSize')}${diskInterface}}`);
  if (isWindows) {
    // An empty CD drive for UTM's guest tools (buildInstallGuestToolsScript): the drivers for the network and display
    drives.push('{removable:true}');
  }

  configuration.push(`drives:{${drives.join(', ')}}`);

  // Scripted Linux VMs start headless, with a serial console and no display: add a display like the UTM wizard does.
  // The serial port is removed afterwards (linuxConfigEdits): `serial ports` in this record compiles to UTM's
  // "serial port" class, and UTM then rejects the whole configuration. macOS guests already get a display.
  if (guestOs === 'linux') {
    configuration.push('displays:{{dynamic resolution:true}}');
  }

  // Windows gets the GL version of the default display, as in UTM's wizard, and sound (scripted QEMU VMs have none)
  if (isWindows) {
    configuration.push(
      `displays:{{hardware:${appleScriptString(windowsDisplayHardware(options.architecture!))}, dynamic resolution:true}}`,
      'sound devices:{{hardware:"intel-hda"}}',
    );
  }

  return [
    TELL_UTM,
    `  make new virtual machine with properties {backend:${backend}, configuration:{${configuration.join(', ')}}}`,
    'end tell',
  ].join('\n');
}

/**
 * Installs macOS on a VM created with guestOs macOS and waits for it to finish. Logs the progress every 30 seconds.
 * The IPSW download (when none was given) and the install take 15 to 60 minutes.
 */
export function buildInstallMacOSScript(name: string): string {
  return [
    'with timeout of 86400 seconds',
    `  ${TELL_UTM}`,
    `    set codifyVm to ${vmSpecifier(name)}`,
    '    install codifyVm',
    '    set codifyLastLogged to -1',
    '    repeat',
    '      set codifyProgress to query install codifyVm',
    '      if not installing of codifyProgress then exit repeat',
    '      set codifyPercent to round ((progress of codifyProgress) * 100)',
    '      if codifyPercent is not codifyLastLogged then',
    '        log "Installing macOS: " & codifyPercent & "%"',
    '        set codifyLastLogged to codifyPercent',
    '      end if',
    '      delay 30',
    '    end repeat',
    '  end tell',
    'end timeout',
  ].join('\n');
}

/**
 * Imports a .utm bundle (UTM copies it into its own storage) and renames the copy. Copying a large VM takes longer than
 * AppleScript's default timeout of 2 minutes.
 */
export function buildImportScript(bundlePath: string, name: string): string {
  return [
    'with timeout of 3600 seconds',
    `  ${TELL_UTM}`,
    `    set codifyVm to import new virtual machine from (POSIX file ${appleScriptString(bundlePath)})`,
    '    set codifyConfig to configuration of codifyVm',
    `    set name of codifyConfig to ${appleScriptString(name)}`,
    '    update configuration of codifyVm with codifyConfig',
    '  end tell',
    'end timeout',
  ].join('\n');
}

/** Display card of a Windows VM: the GL version of the default one for its architecture */
export function windowsDisplayHardware(architecture: string): string {
  return architecture === 'aarch64' ? 'virtio-ramfb-gl' : 'virtio-vga-gl';
}

/**
 * Downloads UTM's guest tools for Windows (drivers for the network, display and clipboard, and the SPICE agent) and
 * puts them in the VM's empty CD drive. Windows' own installer has no driver for the VM's network card.
 */
export function buildInstallGuestToolsScript(name: string): string {
  return [
    'with timeout of 3600 seconds',
    `  ${TELL_UTM}`,
    `    install guest tools ${vmSpecifier(name)}`,
    '  end tell',
    'end timeout',
  ].join('\n');
}

export type PlistEdit = readonly [key: string, type: '-array' | '-bool' | '-string', value?: string];

/**
 * `plutil -replace` edits that set up a scripted VM like the UTM wizard does. UTM's scripting gives Linux and Windows
 * VMs a serial port, where the boot menu and the kernel's console can go so the window stays black, and Linux VMs on
 * Apple Virtualization no keyboard or pointer, so the window takes no input. macOS VMs need none.
 */
export function guestConfigEdits(guestOs: GuestOs, backend: Backend): PlistEdit[] {
  if (guestOs === 'macOS') {
    return [];
  }

  const edits: PlistEdit[] = [['Serial', '-array']];
  if (guestOs === 'linux' && backend === 'apple') {
    edits.push(
      ['Virtualization.Keyboard', '-string', 'Generic'],
      ['Virtualization.Pointer', '-string', 'Mouse'],
      ['Virtualization.Audio', '-bool', 'true'],
      ['Virtualization.AudioInput', '-bool', 'false'],
    );
  }

  return edits;
}

/** Copies a stopped VM and all of its data to a .utm bundle at `bundlePath` (sparse, so empty disk space isn't copied). */
export function buildExportScript(name: string, bundlePath: string): string {
  return [
    'with timeout of 86400 seconds',
    `  ${TELL_UTM}`,
    `    export ${vmSpecifier(name)} to (POSIX file ${appleScriptString(bundlePath)})`,
    '  end tell',
    'end timeout',
  ].join('\n');
}

/** Waits up to `timeoutSeconds` for UTM to list a VM, e.g. one just opened with `open`. Fails when it doesn't. */
export function buildWaitForVmScript(name: string, timeoutSeconds = 60): string {
  return [
    TELL_UTM,
    `  repeat ${integer(timeoutSeconds, 'timeoutSeconds')} times`,
    `    if exists ${vmSpecifier(name)} then return`,
    '    delay 1',
    '  end repeat',
    'end tell',
    `error ${appleScriptString(`UTM didn't add the "${name}" virtual machine. Open UTM to see why.`)}`,
  ].join('\n');
}

/** Folder name of a VM's bundle: its name with the characters macOS paths can't hold replaced. */
export function vmBundleName(name: string): string {
  return `${name.replaceAll(/[/:]/g, '-')}.utm`;
}

/**
 * Prints the VM's state as key=value lines (see parseVmState), or `missing=true` when UTM has no VM with that name.
 * UTM's scripting doesn't report a drive's virtual size: read it from the disk images in the bundle (`file`).
 */
export function buildReadScript(name: string): string {
  return [
    TELL_UTM,
    `  if not (exists ${vmSpecifier(name)}) then return "missing=true"`,
    `  set codifyVm to ${vmSpecifier(name)}`,
    '  set codifyConfig to configuration of codifyVm',
    // Enumerations are compared rather than coerced to text, which can give raw codes outside of UTM's dictionary
    '  set codifyBackend to backend of codifyVm',
    '  set codifyBackendText to "unavailable"',
    '  if codifyBackend is apple then set codifyBackendText to "apple"',
    '  if codifyBackend is qemu then set codifyBackendText to "qemu"',
    '  set codifyStatus to status of codifyVm',
    '  set codifyStatusText to "stopped"',
    ...['starting', 'started', 'pausing', 'paused', 'resuming', 'stopping'].map((status) => `  if codifyStatus is ${status} then set codifyStatusText to "${status}"`),
    '  set codifyOutput to "backend=" & codifyBackendText & linefeed',
    '  set codifyOutput to codifyOutput & "status=" & codifyStatusText & linefeed',
    '  set codifyOutput to codifyOutput & "memory=" & (memory of codifyConfig) & linefeed',
    '  set codifyOutput to codifyOutput & "cpuCores=" & (cpu cores of codifyConfig) & linefeed',
    // Older UTM versions don't have `file` (-1728), and in one expression AppleScript asks UTM for its POSIX path,
    // which UTM can't answer (-1700): get it first, and leave it empty when it can't be read
    '  set codifyFilePath to ""',
    '  try',
    '    set codifyFile to file of codifyVm',
    '    set codifyFilePath to POSIX path of codifyFile',
    '  end try',
    '  set codifyOutput to codifyOutput & "file=" & codifyFilePath',
    '  return codifyOutput',
    'end tell',
  ].join('\n');
}

export interface UpdateVmOptions {
  cpuCores?: number;
  /** Grows the primary disk, in MiB. Disks can't shrink */
  diskSizeMiB?: number;
  memory?: number;
}

/** Changes the hardware of a stopped VM. */
export function buildUpdateScript(name: string, options: UpdateVmOptions): string {
  const lines = [
    TELL_UTM,
    `  set codifyVm to ${vmSpecifier(name)}`,
    '  set codifyConfig to configuration of codifyVm',
  ];

  if (options.memory !== undefined) {
    lines.push(`  set memory of codifyConfig to ${integer(options.memory, 'memory')}`);
  }

  if (options.cpuCores !== undefined) {
    lines.push(`  set cpu cores of codifyConfig to ${integer(options.cpuCores, 'cpuCores')}`);
  }

  if (options.diskSizeMiB !== undefined) {
    // Existing drive records have no guest size: replace the primary drive's record with its id and the new size.
    // UTM grows QCOW2 images (QEMU) and refuses to shrink them.
    const size = integer(options.diskSizeMiB, 'diskSize');
    lines.push(
      '  set codifyDrives to drives of codifyConfig',
      '  repeat with codifyIndex from 1 to count of codifyDrives',
      '    set codifyDrive to item codifyIndex of codifyDrives',
      '    set codifySourcePath to ""',
      '    try',
      '      set codifySource to source of codifyDrive',
      '      set codifySourcePath to POSIX path of codifySource',
      '    end try',
      '    if not (removable of codifyDrive) and codifySourcePath does not end with ".fd" then',
      `      set item codifyIndex of codifyDrives to {id:(id of codifyDrive), guest size:${size}}`,
      '      exit repeat',
      '    end if',
      '  end repeat',
      '  set drives of codifyConfig to codifyDrives',
    );
  }

  lines.push('  update configuration of codifyVm with codifyConfig', 'end tell');
  return lines.join('\n');
}

/**
 * Puts an installer ISO in the VM's removable drive. UTM keeps the image of a removable drive in its registry, not in
 * config.plist, so a VM that was exported and deleted (to edit its config.plist or move it to another disk) comes back
 * with an empty drive and nothing to boot from.
 */
export function buildAttachIsoScript(name: string, isoPath: string): string {
  return [
    TELL_UTM,
    `  set codifyVm to ${vmSpecifier(name)}`,
    '  set codifyConfig to configuration of codifyVm',
    '  set codifyDrives to drives of codifyConfig',
    '  repeat with codifyIndex from 1 to count of codifyDrives',
    '    set codifyDrive to item codifyIndex of codifyDrives',
    '    if removable of codifyDrive then',
    `      set item codifyIndex of codifyDrives to {id:(id of codifyDrive), source:(POSIX file ${appleScriptString(isoPath)})}`,
    '      exit repeat',
    '    end if',
    '  end repeat',
    '  set drives of codifyConfig to codifyDrives',
    '  update configuration of codifyVm with codifyConfig',
    'end tell',
  ].join('\n');
}

export interface MacOSAccount {
  autoLogin?: boolean;
  fullName?: string;
  password: string;
  remoteLogin?: boolean;
  username: string;
}

/**
 * Starts the VM. With an account, the first start after installing macOS creates that account and skips Setup
 * Assistant (UTM's guest provisioning, macOS 27 or later on the host and the guest).
 */
export function buildStartScript(name: string, account?: MacOSAccount): string {
  let start = 'start codifyVm';
  if (account) {
    const fields = [
      `username:${appleScriptString(account.username)}`,
      `password:${appleScriptString(account.password)}`,
      `automatic login:${account.autoLogin ?? false}`,
      `remote login:${account.remoteLogin ?? false}`,
    ];
    if (account.fullName) {
      fields.splice(1, 0, `full name:${appleScriptString(account.fullName)}`);
    }

    start += ` provisioning {${fields.join(', ')}}`;
  }

  return [
    TELL_UTM,
    `  set codifyVm to ${vmSpecifier(name)}`,
    `  ${start}`,
    'end tell',
  ].join('\n');
}

/**
 * Asks the guest to shut down and waits up to `timeoutSeconds` for it, then stops it by force. `force` skips the
 * request (used before deleting).
 */
export function buildStopScript(name: string, { force = false, timeoutSeconds = 120 } = {}): string {
  const lines = [
    TELL_UTM,
    `  set codifyVm to ${vmSpecifier(name)}`,
    '  if status of codifyVm is stopped then return',
  ];

  if (force) {
    lines.push('  stop codifyVm by force');
  } else {
    lines.push(
      '  stop codifyVm by request',
      `  repeat ${integer(Math.ceil(timeoutSeconds / 5), 'timeoutSeconds')} times`,
      '    if status of codifyVm is stopped then exit repeat',
      '    delay 5',
      '  end repeat',
      '  if status of codifyVm is not stopped then stop codifyVm by force',
    );
  }

  lines.push(
    '  repeat 60 times',
    '    if status of codifyVm is stopped then exit repeat',
    '    delay 1',
    '  end repeat',
    'end tell',
  );
  return lines.join('\n');
}

/** Deletes the VM and all of its data. */
export function buildDeleteScript(name: string): string {
  return [
    TELL_UTM,
    `  if exists ${vmSpecifier(name)} then delete ${vmSpecifier(name)}`,
    'end tell',
  ].join('\n');
}

export interface VmState {
  backend: string;
  cpuCores?: number;
  /** POSIX path of the VM's .utm bundle */
  file?: string;
  memory?: number;
  status: string;
}

/** Parses the output of buildReadScript. null when the VM doesn't exist. */
export function parseVmState(output: string): VmState | null {
  const values = new Map<string, string>();
  for (const line of output.split(/\r?\n/)) {
    const match = line.trim().match(/^(\w+)=(.*)$/);
    if (match) {
      values.set(match[1], match[2].trim());
    }
  }

  if (values.get('missing') === 'true' || !values.has('status')) {
    return null;
  }

  const number = (key: string): number | undefined => {
    const value = Number.parseInt(values.get(key) ?? '', 10);
    return Number.isNaN(value) || value <= 0 ? undefined : value;
  };

  return {
    backend: values.get('backend') ?? '',
    cpuCores: number('cpuCores'),
    file: values.get('file') || undefined,
    memory: number('memory'),
    status: values.get('status')!,
  };
}

const QCOW2_MAGIC = 0x51_46_49_FB;

/**
 * Virtual size in MiB of a disk image, from the first 32 bytes of the file and its size on disk. QCOW2 images (QEMU)
 * store it in their header; raw images (.img, Apple Virtualization) are as large as the disk. null for anything else.
 */
export function diskImageSizeMiB(fileName: string, header: Uint8Array, fileSize: number): null | number {
  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  if (header.byteLength >= 32 && view.getUint32(0) === QCOW2_MAGIC) {
    return Number(view.getBigUint64(24) / 1_048_576n);
  }

  if (/\.(img|raw)$/i.test(fileName)) {
    return Math.floor(fileSize / 1_048_576);
  }

  return null;
}

/** Disk images in a VM bundle's Data folder that can be the primary disk (not EFI variables or save states). */
export function isDiskImageName(fileName: string): boolean {
  return /\.(qcow2|img|raw)$/i.test(fileName);
}

/** UTM's default architecture for a new QEMU VM on this Mac. */
export function defaultArchitecture(isArm: boolean): string {
  return isArm ? 'aarch64' : 'x86_64';
}

/** File name for a downloaded installer, from its URL ("ubuntu-26.04.1-desktop-arm64.iso"). */
export function fileNameFromUrl(url: string, fallback: string): string {
  try {
    const name = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '');
    return /^[\w.+-]+$/.test(name) ? name : fallback;
  } catch {
    return fallback;
  }
}

export function isUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}
