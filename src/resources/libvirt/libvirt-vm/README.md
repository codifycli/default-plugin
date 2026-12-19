# libvirt-vm

A virtual machine is a whole computer simulated in software, with its own operating system, disk and memory, running in a window or in the background on your machine. On Linux, [libvirt](https://codifycli.com/resources/libvirt) runs them on KVM at close to native speed.

This resource creates one libvirt VM and keeps its memory, CPUs, disk size and running state in line with the config. It can start from a distro's cloud image, which boots ready to use with your user, SSH keys and packages, or from an installer ISO that you click through. Linux only. Part of the [libvirt group](https://codifycli.com/resources/groups/libvirt).

## How it works

**From a cloud image** (`image`): Linux distributions publish small disk images made for clouds, such as Ubuntu's `noble-server-cloudimg-amd64.img` or Debian's `debian-12-genericcloud-amd64.qcow2`. Codify downloads the image, copies it to `/var/lib/libvirt/images/<vmName>.qcow2`, grows it to `diskSize`, and writes a cloud-init disk next to it (`<vmName>-cloud-init.iso`). On the first boot, cloud-init inside the VM creates your user with sudo, adds your SSH keys (by default your `~/.ssh/id_ed25519.pub`, `id_ecdsa.pub` and `id_rsa.pub`), sets the password if you gave one and installs the packages. Then `virt-install` creates the VM and starts it.

```json
[
  { "type": "libvirt", "os": ["linux"] },
  {
    "type": "libvirt-vm",
    "vmName": "ubuntu-dev",
    "image": "https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-amd64.img",
    "osVariant": "ubuntu24.04",
    "memory": 4096,
    "cpus": 4,
    "diskSize": 40,
    "cloudInit": {
      "password": "${{ secrets.user.VM_PASSWORD }}",
      "packages": ["git", "build-essential"]
    },
    "autostart": true,
    "os": ["linux"]
  }
]
```

Find the VM's address with `virsh -c qemu:///system domifaddr ubuntu-dev`, then `ssh <you>@<address>`.

**From an installer ISO** (`iso`): Codify puts the ISO in `/var/lib/libvirt/images` (the VM's QEMU process can't read files in your home folder), creates an empty disk and boots the installer. Open the VM in virt-manager, or with `virt-viewer`, to install.

`image`, `iso`, `osVariant` and `cloudInit` are only used when the VM is created. Changing them later doesn't touch the VM.

**Changes**: memory and CPUs are saved in the VM's configuration and apply the next time it boots, so a running VM keeps going. The disk can grow, also while the VM runs, and cloud images grow their filesystem on the next boot. It never shrinks. `running: false` shuts the guest down cleanly (and waits up to two minutes), `running: true` starts it, and `autostart` starts it with the machine.

## Destroying

Destroying the resource turns the VM off, removes it from libvirt and deletes the disk and cloud-init files Codify created for it. Everything on that disk is gone. Installer ISOs stay in `/var/lib/libvirt/images`, and so do disks of a VM that wasn't made by Codify.

## Notes

- `codify import libvirt-vm` lists every VM on the system connection.
- The VM needs `/dev/kvm`. Inside another VM, turn on nested virtualization first.
- `osVariant` takes libvirt's names (`virt-install --osinfo list`). Left out, libvirt detects it from an ISO and uses generic hardware otherwise, which works but can be slower.
