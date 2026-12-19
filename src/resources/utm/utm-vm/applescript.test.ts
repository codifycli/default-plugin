import { describe, expect, it } from 'vitest';

import {
  buildAttachIsoScript,
  appleScriptString,
  buildCreateScript,
  buildDeleteScript,
  buildExportScript,
  buildImportScript,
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
  guestConfigEdits,
  buildInstallGuestToolsScript,
  windowsDisplayHardware,
  parseVmState,
  vmBundleName,
} from './applescript.js';

describe('appleScriptString', () => {
  it('quotes and escapes backslashes and double quotes', () => {
    expect(appleScriptString('Ubuntu')).toBe('"Ubuntu"');
    expect(appleScriptString('a "b" \\ c')).toBe(String.raw`"a \"b\" \\ c"`);
  });

  it('keeps an injected command inside the string', () => {
    const quoted = appleScriptString('x" & (do shell script "rm -rf ~") & "');
    expect(quoted).toBe(String.raw`"x\" & (do shell script \"rm -rf ~\") & \""`);
  });
});

describe('buildCreateScript', () => {
  it('creates an Apple Virtualization Linux VM with the ISO, a disk and a display', () => {
    const script = buildCreateScript({
      name: 'Ubuntu',
      guestOs: 'linux',
      backend: 'apple',
      memory: 8192,
      cpuCores: 4,
      diskSizeMiB: 65_536,
      isoPath: '/Users/me/Downloads/ubuntu.iso',
    });

    expect(script).toContain('make new virtual machine with properties {backend:apple, configuration:{name:"Ubuntu", memory:8192, cpu cores:4, drives:{{removable:true, source:(POSIX file "/Users/me/Downloads/ubuntu.iso")}, {guest size:65536}}, displays:{{dynamic resolution:true}}}}');
    expect(script).not.toContain('architecture');
    expect(script).not.toContain('os:macOS');
  });

  it('creates a QEMU VM with its architecture', () => {
    const script = buildCreateScript({
      name: 'Intel Debian', guestOs: 'linux', backend: 'qemu', architecture: 'x86_64', diskSizeMiB: 32_768,
    });

    expect(script).toContain('{backend:qemu, configuration:{name:"Intel Debian", architecture:"x86_64", drives:{{guest size:32768}}, displays:{{dynamic resolution:true}}}}');
  });

  it('creates a macOS VM from an IPSW, or from the latest one when none is given', () => {
    const withIpsw = buildCreateScript({
      name: 'macOS', guestOs: 'macOS', backend: 'apple', diskSizeMiB: 131_072, ipswPath: '/tmp/restore.ipsw',
    });
    expect(withIpsw).toContain('configuration:{name:"macOS", os:macOS, macRecoveryIpsw:(POSIX file "/tmp/restore.ipsw"), drives:{{guest size:131072}}}');

    const latest = buildCreateScript({ name: 'macOS', guestOs: 'macOS', backend: 'apple', diskSizeMiB: 131_072 });
    expect(latest).toContain('os:macOS, drives:');
    expect(latest).not.toContain('macRecoveryIpsw');
    expect(latest).not.toContain('displays');
  });

  it('ignores an ISO for macOS guests', () => {
    const script = buildCreateScript({
      name: 'macOS', guestOs: 'macOS', backend: 'apple', diskSizeMiB: 131_072, isoPath: '/tmp/x.iso',
    });
    expect(script).not.toContain('x.iso');
  });

  it('rejects impossible combinations', () => {
    expect(() => buildCreateScript({ name: 'a', guestOs: 'macOS', backend: 'qemu', architecture: 'aarch64', diskSizeMiB: 1 }))
      .toThrow(/apple backend/);
    expect(() => buildCreateScript({ name: 'a', guestOs: 'linux', backend: 'qemu', diskSizeMiB: 1 }))
      .toThrow(/architecture/);
    expect(() => buildCreateScript({ name: 'a', guestOs: 'linux', backend: 'apple', diskSizeMiB: 1.5 }))
      .toThrow(/whole number/);
  });
});

describe('buildUpdateScript', () => {
  it('sets memory and CPU cores', () => {
    const script = buildUpdateScript('Ubuntu', { memory: 4096, cpuCores: 2 });
    expect(script).toContain('set codifyVm to virtual machine named "Ubuntu"');
    expect(script).toContain('set memory of codifyConfig to 4096');
    expect(script).toContain('set cpu cores of codifyConfig to 2');
    expect(script).not.toContain('drives');
    expect(script.trim().split('\n').at(-2)).toBe('  update configuration of codifyVm with codifyConfig');
  });

  it('replaces the primary drive record with its id and the new size', () => {
    const script = buildUpdateScript('Ubuntu', { diskSizeMiB: 102_400 });
    expect(script).toContain('set item codifyIndex of codifyDrives to {id:(id of codifyDrive), guest size:102400}');
    expect(script).toContain('if not (removable of codifyDrive) and codifySourcePath does not end with ".fd" then');
    expect(script).toContain('set drives of codifyConfig to codifyDrives');
    expect(script).not.toContain('set memory');
  });
});

describe('buildStartScript', () => {
  it('starts a VM', () => {
    expect(buildStartScript('Ubuntu')).toContain('  start codifyVm\n');
  });

  it('provisions a macOS account on the first start', () => {
    const script = buildStartScript('macOS', {
      username: 'admin', password: 'p"w', fullName: 'Ad Min', autoLogin: true, remoteLogin: true,
    });
    expect(script).toContain(String.raw`start codifyVm provisioning {username:"admin", full name:"Ad Min", password:"p\"w", automatic login:true, remote login:true}`);
  });

  it('defaults the provisioning flags to false', () => {
    expect(buildStartScript('macOS', { username: 'admin', password: 'pw' }))
      .toContain('provisioning {username:"admin", password:"pw", automatic login:false, remote login:false}');
  });
});

describe('buildStopScript', () => {
  it('asks the guest to shut down, then forces it after the timeout', () => {
    const script = buildStopScript('Ubuntu', { timeoutSeconds: 60 });
    expect(script).toContain('stop codifyVm by request');
    expect(script).toContain('repeat 12 times');
    expect(script).toContain('if status of codifyVm is not stopped then stop codifyVm by force');
  });

  it('forces the stop', () => {
    const script = buildStopScript('Ubuntu', { force: true });
    expect(script).toContain('stop codifyVm by force');
    expect(script).not.toContain('by request');
  });
});

describe('other scripts', () => {
  it('deletes only an existing VM', () => {
    expect(buildDeleteScript('Ubuntu')).toContain('if exists virtual machine named "Ubuntu" then delete virtual machine named "Ubuntu"');
  });

  it('imports and renames a bundle', () => {
    const script = buildImportScript('/tmp/x/Debian.utm', 'Debian');
    expect(script).toContain('import new virtual machine from (POSIX file "/tmp/x/Debian.utm")');
    expect(script).toContain('set name of codifyConfig to "Debian"');
    // UTM copies the whole bundle before it answers
    expect(script.startsWith('with timeout of 3600 seconds')).toBe(true);
  });

  it('waits for the macOS install', () => {
    const script = buildInstallMacOSScript('macOS');
    expect(script).toContain('install codifyVm');
    expect(script).toContain('set codifyProgress to query install codifyVm');
    expect(script).toContain('with timeout of 86400 seconds');
  });

  it('reads the VM state or reports it missing', () => {
    const script = buildReadScript('Ubuntu');
    expect(script).toContain('if not (exists virtual machine named "Ubuntu") then return "missing=true"');
    expect(script).toContain('if codifyStatus is started then set codifyStatusText to "started"');
    expect(script).toContain('set codifyFile to file of codifyVm');
    // Older UTM versions have no `file`: the read must not fail for it
    expect(script).toMatch(/try\n\s+set codifyFile to file of codifyVm\n\s+set codifyFilePath to POSIX path of codifyFile\n\s+end try/);
    expect(script).toContain('POSIX path of codifyFile');
  });
});

describe('buildAttachIsoScript', () => {
  it('puts the ISO in the removable drive and keeps the other drives', () => {
    const script = buildAttachIsoScript('ubuntu', '/Volumes/T7/UTM/ubuntu.iso');
    expect(script).toContain('if removable of codifyDrive then');
    expect(script).toContain('{id:(id of codifyDrive), source:(POSIX file "/Volumes/T7/UTM/ubuntu.iso")}');
    expect(script).toContain('update configuration of codifyVm with codifyConfig');
  });
});

describe('parseVmState', () => {
  it('parses the read script output', () => {
    expect(parseVmState('backend=qemu\nstatus=started\nmemory=8192\ncpuCores=4\nfile=/Users/me/Library/Containers/com.utmapp.UTM/Data/Documents/Ubuntu.utm/\n'))
      .toEqual({
        backend: 'qemu',
        status: 'started',
        memory: 8192,
        cpuCores: 4,
        file: '/Users/me/Library/Containers/com.utmapp.UTM/Data/Documents/Ubuntu.utm/',
      });
  });

  it('treats 0 CPU cores (the host default) as unset', () => {
    expect(parseVmState('backend=apple\r\nstatus=stopped\r\nmemory=4096\r\ncpuCores=0\r\nfile=/x.utm')?.cpuCores).toBeUndefined();
  });

  it('returns null for a missing VM or unexpected output', () => {
    expect(parseVmState('missing=true')).toBeNull();
    expect(parseVmState('execution error: UTM got an error (-1728)')).toBeNull();
  });
});

describe('diskImageSizeMiB', () => {
  it('reads the virtual size from a QCOW2 header', () => {
    const header = new Uint8Array(32);
    const view = new DataView(header.buffer);
    view.setUint32(0, 0x51_46_49_FB);
    view.setBigUint64(24, 64n * 1024n * 1024n * 1024n);
    // A sparse image is much smaller on disk than its virtual size
    expect(diskImageSizeMiB('disk.qcow2', header, 2_000_000)).toBe(65_536);
  });

  it('uses the file size of a raw image', () => {
    expect(diskImageSizeMiB('disk.img', new Uint8Array(32), 128 * 1024 * 1024 * 1024)).toBe(131_072);
  });

  it('returns null for unknown formats', () => {
    expect(diskImageSizeMiB('efi_vars.fd', new Uint8Array(32), 67_108_864)).toBeNull();
  });

  it('knows which files are disk images', () => {
    expect(isDiskImageName('ABC.qcow2')).toBe(true);
    expect(isDiskImageName('disk.img')).toBe(true);
    expect(isDiskImageName('efi_vars.fd')).toBe(false);
    expect(isDiskImageName('vmstate')).toBe(false);
  });
});

describe('helpers', () => {
  it('picks the default QEMU architecture', () => {
    expect(defaultArchitecture(true)).toBe('aarch64');
    expect(defaultArchitecture(false)).toBe('x86_64');
  });

  it('names downloads after the URL, with a safe fallback', () => {
    expect(fileNameFromUrl('https://cdimage.ubuntu.com/releases/26.04/release/ubuntu-26.04.1-desktop-arm64.iso', 'linux.iso'))
      .toBe('ubuntu-26.04.1-desktop-arm64.iso');
    expect(fileNameFromUrl('https://example.com/download?id=1', 'linux.iso')).toBe('download');
    expect(fileNameFromUrl('https://example.com/', 'linux.iso')).toBe('linux.iso');
    expect(fileNameFromUrl('https://example.com/a%20b%3B.iso', 'linux.iso')).toBe('linux.iso');
    expect(fileNameFromUrl('not a url', 'linux.iso')).toBe('linux.iso');
  });

  it('recognizes URLs', () => {
    expect(isUrl('https://example.com/x.iso')).toBe(true);
    expect(isUrl('HTTP://example.com/x.iso')).toBe(true);
    expect(isUrl('~/Downloads/x.iso')).toBe(false);
  });
});

describe('storage on another disk', () => {
  it('exports the VM to the bundle path, with a long timeout', () => {
    const script = buildExportScript('Ubuntu "x"', '/Volumes/External/VMs/Ubuntu.utm');
    expect(script).toContain('with timeout of 86400 seconds');
    expect(script).toContain(String.raw`export virtual machine named "Ubuntu \"x\"" to (POSIX file "/Volumes/External/VMs/Ubuntu.utm")`);
  });

  it('waits for UTM to list the opened VM, then fails', () => {
    const script = buildWaitForVmScript('Ubuntu', 30);
    expect(script).toContain('repeat 30 times');
    expect(script).toContain('if exists virtual machine named "Ubuntu" then return');
    expect(script.trim().split('\n').at(-1)).toMatch(/^error "UTM didn't add the \\"Ubuntu\\" virtual machine/);
  });

  it('names the bundle after the VM, without path separators', () => {
    expect(vmBundleName('Ubuntu')).toBe('Ubuntu.utm');
    expect(vmBundleName('a/b:c')).toBe('a-b-c.utm');
  });
});

describe('script variables', () => {
  const allScripts = () => [
    buildCreateScript({ name: 'U', guestOs: 'linux', backend: 'apple', isoPath: '/u.iso', diskSizeMiB: 1024 }),
    buildInstallMacOSScript('X'),
    buildImportScript('/a.utm', 'X'),
    buildReadScript('X'),
    buildUpdateScript('X', { cpuCores: 2, diskSizeMiB: 2048, memory: 1024 }),
    buildAttachIsoScript('X', '/u.iso'),
    buildStartScript('X'),
    buildStopScript('X'),
    buildDeleteScript('X'),
    buildExportScript('X', '/b.utm'),
    buildWaitForVmScript('X'),
  ];

  it('addresses UTM by its path, so its dictionary loads right after it is installed', () => {
    for (const script of allScripts()) {
      expect(script).toContain('tell application "/Applications/UTM.app"');
      expect(script).not.toContain('tell application "UTM"');
    }
  });

  it('only declares codify prefixed variables, which no UTM dictionary term can shadow', () => {
    // A variable named like a term of UTM's dictionary (ex: "st") doesn't compile
    const scripts = [
      buildCreateScript({ name: 'U', guestOs: 'linux', backend: 'apple', isoPath: '/u.iso', diskSizeMiB: 1024 }),
      buildInstallMacOSScript('X'),
      buildImportScript('/a.utm', 'X'),
      buildReadScript('X'),
      buildUpdateScript('X', { cpuCores: 2, diskSizeMiB: 2048, memory: 1024 }),
      buildStartScript('X', { password: 'p', username: 'u' }),
      buildStopScript('X'),
      buildStopScript('X', { force: true }),
      buildDeleteScript('X'),
      buildExportScript('X', '/b.utm'),
      buildWaitForVmScript('X'),
    ].join('\n');
    const declared = [...scripts.matchAll(/^\s*(?:set|repeat with) (\w+) (?:to|from)\b/gm)].map((m) => m[1]);
    expect(declared.length).toBeGreaterThan(10);
    expect(declared.filter((name) => !name.startsWith('codify'))).toEqual([]);
    expect(scripts).not.toMatch(/\b(?:of|with) (?:vm|config)\b/);
    // POSIX path of a property of an app object is sent to the app, which can't answer it (-1700)
    expect(scripts).not.toMatch(/POSIX path of \((?:file|source) of /);
  });
});

describe('Linux VMs', () => {
  it('gives Linux VMs a display', () => {
    for (const backend of ['apple', 'qemu'] as const) {
      const script = buildCreateScript({ name: 'U', guestOs: 'linux', backend, architecture: 'aarch64', diskSizeMiB: 1024 });
      expect(script).toContain('displays:{{dynamic resolution:true}}');
      // In the record, `serial ports` compiles to UTM's "serial port" class and UTM rejects the configuration
      expect(script).not.toMatch(/serial port/);
    }
  });

  it('removes the serial port of every Linux VM and adds input devices on Apple Virtualization', () => {
    expect(guestConfigEdits('linux', 'qemu')).toEqual([['Serial', '-array']]);
    expect(guestConfigEdits('linux', 'apple')).toEqual([
      ['Serial', '-array'],
      ['Virtualization.Keyboard', '-string', 'Generic'],
      ['Virtualization.Pointer', '-string', 'Mouse'],
      ['Virtualization.Audio', '-bool', 'true'],
      ['Virtualization.AudioInput', '-bool', 'false'],
    ]);
  });
});

describe('Windows VMs', () => {
  const windows = (architecture: string) => buildCreateScript({
    name: 'Windows 11',
    guestOs: 'windows',
    backend: 'qemu',
    architecture,
    memory: 8192,
    diskSizeMiB: 65_536,
    isoPath: '/Users/me/Downloads/Win11_Arm64.iso',
  });

  it('sets up a VM like UTM\'s wizard does for Windows on Apple silicon', () => {
    expect(windows('aarch64')).toContain('make new virtual machine with properties {backend:qemu, configuration:{name:"Windows 11", architecture:"aarch64", memory:8192, tpm:true, rtc local time:true, drives:{{removable:true, source:(POSIX file "/Users/me/Downloads/Win11_Arm64.iso")}, {guest size:65536, interface:NVMe}, {removable:true}}, displays:{{hardware:"virtio-ramfb-gl", dynamic resolution:true}}, sound devices:{{hardware:"intel-hda"}}}}');
  });

  it('keeps the default disk interface and a VGA card on Intel', () => {
    const script = windows('x86_64');
    expect(script).toContain('{guest size:65536}, {removable:true}');
    expect(script).not.toContain('NVMe');
    expect(script).toContain('displays:{{hardware:"virtio-vga-gl", dynamic resolution:true}}');
  });

  it('needs QEMU', () => {
    expect(() => buildCreateScript({ name: 'W', guestOs: 'windows', backend: 'apple', diskSizeMiB: 1024 }))
      .toThrow(/qemu backend/);
  });

  it('removes the serial port, and leaves macOS VMs alone', () => {
    expect(guestConfigEdits('windows', 'qemu')).toEqual([['Serial', '-array']]);
    expect(guestConfigEdits('macOS', 'apple')).toEqual([]);
  });

  it('mounts UTM\'s guest tools', () => {
    const script = buildInstallGuestToolsScript('Windows 11');
    expect(script).toContain('install guest tools virtual machine named "Windows 11"');
    expect(script).toContain('with timeout of 3600 seconds');
    expect(script).toContain('tell application "/Applications/UTM.app"');
  });

  it('picks the GL display card for the architecture', () => {
    expect(windowsDisplayHardware('aarch64')).toBe('virtio-ramfb-gl');
    expect(windowsDisplayHardware('x86_64')).toBe('virtio-vga-gl');
  });
});
