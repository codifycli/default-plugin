# virtualbox-vm

A virtual machine is a whole computer simulated in software, with its own operating system, disk and memory, running in a window on your machine. [VirtualBox](https://codifycli.com/resources/virtualbox) is a free app for running them on macOS and Linux.

This resource creates one VirtualBox VM and keeps its memory, CPUs, disk size, SSH port and running state in line with the config. It can install Linux or Windows from an ISO without any clicks, import an `.ova` appliance, or make an empty VM. The VM shows up in the VirtualBox app like any other. Part of the [VirtualBox group](https://codifycli.com/resources/groups/virtualbox).

## How it works

**Unattended install** (`iso` and `account`): VirtualBox can install Ubuntu, Debian, Fedora, Oracle Linux, Windows and others by itself. Codify downloads the ISO to `~/Downloads` (or uses the path you give), asks VirtualBox which OS it holds (`VBoxManage unattended detect`), creates the VM with VirtualBox's recommended settings for that OS, adds a disk and runs `VBoxManage unattended install` with your account. The password is passed in a file, never on the command line, and it's also the root or administrator password. When the VM starts, the installer runs on its own, installs the Guest Additions (so the window resizes and the clipboard is shared) and reboots into your account.

```json
[
  { "type": "virtualbox" },
  {
    "type": "virtualbox-vm",
    "vmName": "Ubuntu",
    "iso": "https://releases.ubuntu.com/26.04/ubuntu-26.04.1-desktop-amd64.iso",
    "account": { "username": "dev", "password": "${{ secrets.user.VM_PASSWORD }}" },
    "memory": 8192,
    "cpus": 4,
    "diskSize": 64,
    "sshPort": 2222
  }
]
```

For an installer VirtualBox doesn't know, set `unattended: false`: the VM boots the ISO and you install in the window. `osType` (`VBoxManage list ostypes`) picks the virtual hardware when detection gets it wrong.

**Import** (`importFrom`): an `.ova` appliance someone exported from VirtualBox (or another tool) is imported under `vmName`, with your memory and CPUs instead of the appliance's when you set them.

**Empty VM** (neither): a VM with a disk and an empty DVD drive, for when you want to attach an ISO yourself in the app.

New VMs start in a VirtualBox window, or headless with `startType: "headless"` (and always headless on a Linux machine with no desktop session). `running: false` keeps a new VM off. An unattended install then runs the first time you start it.

**Changes**: memory, CPUs and disk size can only change while the VM is off. Codify doesn't turn off a VM you may be using: shut it down, or set `running: false` and Codify shuts it down cleanly (the power button, then waits up to two minutes). The disk can grow but not shrink, and the new space has to be added to the partition inside the VM. `sshPort` forwards `127.0.0.1:<port>` on your machine to port 22 in the VM, with a NAT rule named `codify-ssh`, and changes even while it runs. The VM needs an SSH server: install `openssh-server` in it.

## Destroying

Destroying the resource turns the VM off and deletes it with `VBoxManage unregistervm --delete`, which removes its folder and its disks. Everything on them is gone. ISOs downloaded to `~/Downloads` stay, so the next VM doesn't download them again.

## Notes

- `codify import virtualbox-vm` lists every VM in VirtualBox.
- On Apple silicon, VirtualBox only runs ARM guests: use `arm64` ISOs.
- `iso`, `unattended`, `importFrom`, `osType`, `account` and `installAdditions` are only used when the VM is created. Changing them later doesn't touch the VM.
