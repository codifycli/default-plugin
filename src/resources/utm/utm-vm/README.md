# utm-vm

[UTM](https://mac.getutm.app) runs virtual machines on a Mac: a whole second computer, with its own operating system, memory and disk, in a window. It's handy for running Linux next to macOS, or for testing something that could break your own setup.

This resource creates one UTM virtual machine. It can install macOS without any clicks, boot a Linux or Windows installer, or import a VM someone shared as a `.utm` file, and it sets the VM's memory, CPU cores and disk size and can start or shut it down. It needs [utm](https://codifycli.com/resources/utm). macOS only. Part of the [UTM group](https://codifycli.com/resources/groups/utm).

## How it works

Codify drives UTM through its AppleScript interface with `osascript`. Each VM is found by its `vmName`, so renaming one in the config creates a new VM.

There are four ways to create the VM.

### macOS

Set `"guestOs": "macOS"` (Apple silicon only). Codify creates an Apple Virtualization VM and runs UTM's installer, then waits until macOS is installed. Leave out `ipsw` and UTM downloads the latest macOS your Mac supports (about 15 GB); give a path or URL to install a specific version. The whole thing takes 20 to 60 minutes.

With `macosAccount`, Codify starts the VM right after the install and UTM creates that account, so Setup Assistant never shows up. `remoteLogin` turns on SSH. This needs macOS 27 or later both on your Mac and in the VM. Without it, you click through Setup Assistant in the VM window the first time.

```json
{
  "type": "utm-vm",
  "os": ["macOS"],
  "vmName": "macOS sandbox",
  "guestOs": "macOS",
  "memory": 8192,
  "cpuCores": 4,
  "diskSize": 128,
  "running": true,
  "macosAccount": {
    "username": "admin",
    "password": "${{ secrets.user.MACOS_VM_PASSWORD }}",
    "autoLogin": true,
    "remoteLogin": true
  }
}
```

### Linux from an ISO

This is the default. Codify downloads `iso` to `~/Downloads` (once: the file is reused next time), creates the VM with the ISO in its virtual CD drive and a display, and starts it if `running` is true. UTM's scripting makes Linux VMs without a keyboard or mouse and with a serial console, so Codify sets them up like UTM's own wizard: no serial port, and for Apple Virtualization VMs a keyboard, mouse and sound, written to the VM's `config.plist`. You then go through the distribution's installer in the VM window, like on a real computer. Pick an ISO built for your Mac's CPU: `arm64`/`aarch64` on Apple silicon, `amd64` on Intel.

To run an x86 distribution on Apple silicon, set `"backend": "qemu"` and `"architecture": "x86_64"`. QEMU emulates the CPU, so expect it to be several times slower.

```json
{
  "type": "utm-vm",
  "os": ["macOS"],
  "vmName": "Ubuntu Server (x86)",
  "backend": "qemu",
  "architecture": "x86_64",
  "iso": "https://releases.ubuntu.com/26.04/ubuntu-26.04.1-live-server-amd64.iso",
  "memory": 4096,
  "diskSize": 32
}
```

Arch Linux works the same way. Its official ISO is only built for x86_64, so it runs at full speed on an Intel Mac and through QEMU's emulation on Apple silicon. `archlinux-x86_64.iso` on the Arch mirrors always points to the newest monthly release:

```json
{
  "type": "utm-vm",
  "os": ["macOS"],
  "vmName": "Arch",
  "backend": "qemu",
  "architecture": "x86_64",
  "iso": "https://geo.mirror.pkgbuild.com/iso/latest/archlinux-x86_64.iso",
  "memory": 4096,
  "diskSize": 32,
  "running": true
}
```

For Arch at full speed on Apple silicon, use an ARM build such as [archboot](https://archboot.com)'s aarch64 ISO with the default `apple` backend. It's an unofficial installer, and its file name changes with every build, so download it first and pass the path.

### Windows

Set `"guestOs": "windows"` and give the Windows installer in `iso`. Apple Virtualization can't run Windows, so Windows VMs always use QEMU. Codify sets the VM up the way UTM's own wizard does for Windows 10 and 11:

- a TPM, with Secure Boot keys preloaded, which Windows 11 checks for
- the clock in local time, as Windows expects
- on Apple silicon, an NVMe disk, the only kind the Windows for Arm installer has a driver for
- a display and sound, which UTM's scripting otherwise leaves out
- UTM's guest tools in a second CD drive: the drivers for the network, display and clipboard. UTM downloads them (about 100 MB) the first time.

On Apple silicon, install Windows 11 for Arm. Microsoft has the ISO at [microsoft.com/software-download/windows11arm64](https://www.microsoft.com/software-download/windows11arm64). Its download links expire after a day, so download it and pass the path. On an Intel Mac, use the regular x64 ISO. An x64 Windows on Apple silicon (`"architecture": "x86_64"`) would be emulated and too slow to use.

```json
{
  "type": "utm-vm",
  "os": ["macOS"],
  "vmName": "Windows 11",
  "guestOs": "windows",
  "iso": "~/Downloads/Win11_25H2_English_Arm64.iso",
  "memory": 8192,
  "cpuCores": 4,
  "diskSize": 80,
  "running": true
}
```

`memory` defaults to 4096 for Windows, the least Windows 11 accepts. When the VM starts, press a key when it says "Press any key to boot from CD or DVD", then go through the installer. Setup has no driver for the network card until the guest tools are installed, so when it insists on a connection, press Shift+F10 and type `start ms-cxh:localonly` (or `OOBE\BYPASSNRO` on older Windows 11 releases) to create a local account. Once you reach the desktop, run the installer on the guest tools CD. If the Windows installer loads and then shows a black screen, eject the guest tools from the VM's CD menu in UTM and restart the VM; put them back (CD menu > Install Windows Guest Tools) after setup. [UTM's Windows guide](https://docs.getutm.app/guides/windows/) has more fixes.

### Import a ready-made VM

`importFrom` takes a `.utm` bundle, or a `.zip` holding one, from a path or an `https` URL. UTM copies it into its own storage and Codify renames the copy to `vmName`. `memory`, `cpuCores` and `diskSize` are applied after the import.

### Keeping the VM on another disk

A VM's disk takes as much space as the system you install in it, so 30 to 130 GB is normal. If your Mac's own disk is short on space, set `storageDirectory` to a folder on another drive:

```json
{
  "type": "utm-vm",
  "os": ["macOS"],
  "vmName": "Ubuntu",
  "iso": "https://cdimage.ubuntu.com/releases/26.04/release/ubuntu-26.04.1-desktop-arm64.iso",
  "storageDirectory": "/Volumes/External/VMs",
  "running": true
}
```

UTM can only create a VM in its own storage, so Codify creates it there, has UTM export it to `<storageDirectory>/<vmName>.utm` and deletes the original. UTM keeps the ISO in the VM's CD drive in its own records rather than in the bundle, so it forgets it along with the original, and Codify puts it back. At that point the disk is still empty, and UTM copies it sparsely, so this takes seconds. Codify then opens the bundle in UTM, which lists it like a `.utm` you opened from Finder (with a small arrow on its icon). The install then writes to the other drive. ISOs and IPSWs downloaded from a URL go to the same folder, and so does an `importFrom` download, which UTM then opens in place without copying it.

When the drive isn't plugged in, the apply stops before downloading anything. Later, UTM shows the VM as unavailable while the drive is unplugged and finds it again once it's back. With `guestOs` macOS and no `ipsw`, UTM still downloads the restore image to its own cache on the main disk; pass an `ipsw` URL to download it to the other drive instead.

`storageDirectory` is only used when the VM is created. To move a VM that already exists, right click it in UTM and choose Move.

### After the VM exists

`memory`, `cpuCores` and `diskSize` are kept in sync on every apply. UTM only changes them while the VM is shut down: if it's running, the apply stops with an error, so Codify never turns off a VM you may be using. Set `"running": false` in the same config to let Codify shut it down first. `diskSize` can grow a QEMU VM's disk but never shrink it, and UTM can't resize Apple Virtualization disks, so for those it's only used when creating. The partition inside the guest still has to be grown from the guest.

`running: true` starts the VM on every apply if it's off; `false` asks the guest to shut down and forces it off after two minutes. Leave it out and Codify doesn't touch the power state.

`guestOs`, `backend`, `architecture`, `iso`, `ipsw`, `importFrom`, `macosAccount` and `storageDirectory` are only used when the VM is created. Changing them later does nothing, so an existing VM is never deleted and rebuilt behind your back.

## Destroying

Destroying the resource turns the VM off and deletes it with all of its data, also when it's on another disk. There is no undo. Downloaded ISOs and IPSWs stay in `~/Downloads` (or the `storageDirectory`).

## Notes

- Codify drives UTM with AppleScript, so the first time it does (usually during the plan), macOS asks whether your terminal may control UTM. The dialog opens outside the terminal, sometimes behind other windows, so Codify shows a "waiting for you" panel that tells you to look for it and waits for your answer. Click Allow, then press a key. macOS asks once per terminal app, and there's no way around it: UTM's `utmctl` goes through the same permission. If you clicked Don't Allow, macOS doesn't ask again: Codify opens System Settings > Privacy & Security > Automation, where you turn on UTM under your terminal. During an apply it waits for you to do that and tries again; during a plan it stops and asks you to apply again.
- Codify opens UTM when it reads or changes a VM, so the UTM window may appear during a plan.
- UTM's own gallery at [getutm.app/gallery](https://getutm.app/gallery/) lists more ready-made VMs and installers.
- For VMs on CI machines, look at [tart-vm](https://codifycli.com/resources/tart-vm).
