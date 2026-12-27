# libvirt

[libvirt](https://libvirt.org) is the way most Linux machines run virtual machines. It uses KVM, the hypervisor built into the Linux kernel, and QEMU, which provides the virtual hardware for each VM. libvirt provides a daemon to keep track of your VMs, the `virsh` command to start, stop and change them, `virt-install` to create them, and the virt-manager app to open them in a window. It runs VMs at close to native speed, and people use it for a Windows VM on a Linux desktop or a throwaway Linux to test an install script.

Installs QEMU/KVM, the libvirt daemon, `virsh` and `virt-install`, and optionally virt-manager. Linux only. Part of the [libvirt group](https://codifycli.com/resources/groups/libvirt).

## How it works

Codify installs the packages for your distribution, but only QEMU for your CPU (x86_64 or ARM):

- Debian, Ubuntu and Mint: `qemu-system-x86` (or `qemu-system-arm` and `qemu-efi-aarch64`), `qemu-utils`, `libvirt-daemon-system`, `libvirt-clients`, `virtinst` and `xorriso`.
- Fedora, RHEL, Rocky and Alma: `qemu-kvm`, `qemu-img`, `libvirt`, `virt-install` and `xorriso` (plus `edk2-aarch64` on ARM).
- Arch, Manjaro and EndeavourOS: `qemu-base` (or `qemu-system-aarch64`, `qemu-img` and `edk2-aarch64` on ARM), `libvirt`, `virt-install`, `dnsmasq` and `xorriso`. Arch only lists `dnsmasq` as optional, but the default network needs it.

[libvirt-vm](https://codifycli.com/resources/libvirt-vm) uses `xorriso` to create the small cloud-init disk for setting up VMs from cloud images.

It starts the daemon at boot (on Debian and Ubuntu, `libvirtd`; on Fedora, RHEL and Arch, the `virtqemud` sockets), enables the libvirt `default` network so VMs have internet access through NAT, and adds you to the `libvirt` group so that from the next time you log in, you can manage VMs without sudo.

```json
[
  { "type": "libvirt", "virtManager": true, "os": ["linux"] },
  {
    "type": "libvirt-vm",
    "vmName": "ubuntu-dev",
    "image": "https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-amd64.img",
    "memory": 4096,
    "os": ["linux"]
  }
]
```

By default, virt-manager opens the system connection `qemu:///system`. VMs on the system connection are not visible to GNOME Boxes, which uses a per-user connection.

## Destroying

Destroying the resource removes the packages above and virt-manager, and removes you from the `libvirt` group. It refuses to destroy while libvirt still has VMs, so that you don't leave their disks behind with nothing to run them: destroy the `libvirt-vm` resources first, or delete the VMs in virt-manager.

## Notes

- KVM needs hardware virtualization. Codify warns when there is no `/dev/kvm`: turn on VT-x or AMD-V in the BIOS, or nested virtualization when the machine is itself a VM.
- On a machine with both, VirtualBox and KVM can get in each other's way. [VirtualBox](https://codifycli.com/resources/virtualbox) is the alternative when you also want the same VMs on a Mac.
