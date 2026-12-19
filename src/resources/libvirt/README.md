# libvirt

[libvirt](https://libvirt.org) is how most Linux machines run virtual machines. The work is done by KVM, the hypervisor built into the Linux kernel, and QEMU, which gives each VM its virtual hardware. libvirt sits on top: a daemon that keeps track of your VMs, the `virsh` command to start, stop and change them, `virt-install` to create them, and the virt-manager app to open them in a window. VMs run at close to native speed, so people use it for a Windows VM on a Linux desktop or a throwaway Linux to test an install script.

This resource installs QEMU/KVM, the libvirt daemon, `virsh` and `virt-install`, and optionally virt-manager. Linux only. Part of the [libvirt group](https://codifycli.com/resources/groups/libvirt).

## How it works

Codify installs the packages for your distribution, with QEMU for your CPU only (x86_64 or ARM):

- Debian, Ubuntu and Mint: `qemu-system-x86` (or `qemu-system-arm` and `qemu-efi-aarch64`), `qemu-utils`, `libvirt-daemon-system`, `libvirt-clients`, `virtinst` and `xorriso`.
- Fedora, RHEL, Rocky and Alma: `qemu-kvm`, `qemu-img`, `libvirt`, `virt-install` and `xorriso` (plus `edk2-aarch64` on ARM).
- Arch, Manjaro and EndeavourOS: `qemu-base` (or `qemu-system-aarch64`, `qemu-img` and `edk2-aarch64` on ARM), `libvirt`, `virt-install`, `dnsmasq` and `xorriso`. Arch only lists `dnsmasq` as optional, but the default network needs it.

`xorriso` builds the small cloud-init disk that [libvirt-vm](https://codifycli.com/resources/libvirt-vm) uses to set up VMs made from cloud images.

Then it starts the daemon at boot (`libvirtd` on Debian and Ubuntu, the `virtqemud` sockets on Fedora, RHEL and Arch), turns on libvirt's `default` network, which gives VMs internet access through NAT, and adds you to the `libvirt` group. Members of the group can manage VMs without sudo, from the next time they log in.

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

VMs live on the system connection, `qemu:///system`, which is the one virt-manager opens by default. GNOME Boxes uses a per-user connection, so it doesn't show them.

## Destroying

Destroying the resource removes the packages above and virt-manager, and takes you out of the `libvirt` group. It refuses while libvirt still has VMs, so their disks aren't left behind with nothing to run them: destroy the `libvirt-vm` resources first, or delete the VMs in virt-manager.

## Notes

- KVM needs hardware virtualization. Codify warns when there is no `/dev/kvm`: turn on VT-x or AMD-V in the BIOS, or nested virtualization when the machine is itself a VM.
- On a machine with both, VirtualBox and KVM can get in each other's way. [VirtualBox](https://codifycli.com/resources/virtualbox) is the alternative when you also want the same VMs on a Mac.
