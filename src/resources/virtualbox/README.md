# virtualbox

[VirtualBox](https://www.virtualbox.org) is Oracle's free app for running other operating systems in a window. Each virtual machine gets its own disk, memory and screen, so you can keep an Ubuntu desktop or a Windows install next to your own system, or try something without risking your machine. It runs on macOS, Linux and Windows, and everything the app does can also be done with its `VBoxManage` command, which is what Codify uses.

This resource installs VirtualBox and `VBoxManage` from Oracle's own packages, and optionally Oracle's Extension Pack. Part of the [VirtualBox group](https://codifycli.com/resources/groups/virtualbox).

## How it works

Codify installs the latest stable release:

- **macOS**: it downloads Oracle's installer for your Mac (`macOSArm64` on Apple silicon, `OSX` on Intel) and runs `VirtualBox.pkg` with `installer`. On Intel Macs, macOS asks you to allow Oracle's kernel extension in System Settings › Privacy & Security, followed by a restart.
- **Debian, Ubuntu and Mint**: it adds Oracle's apt repository (`/etc/apt/sources.list.d/virtualbox.list`, with Oracle's key in `/etc/apt/keyrings`) and installs `virtualbox-7.2`. Before that it installs `gcc`, `make`, `perl` and your kernel's headers, which the package needs to build its kernel modules.
- **Fedora, RHEL, Rocky and Alma**: the same with Oracle's dnf repository (`/etc/yum.repos.d/virtualbox.repo`), `VirtualBox-7.2` and `kernel-devel`.
- **Arch, Manjaro and EndeavourOS**: Oracle has no Arch repository, so Codify installs Arch's own `virtualbox` package, which follows Oracle's releases within a few days. The kernel modules come prebuilt in `virtualbox-host-modules-arch` for Arch's standard kernel. For any other kernel (`linux-lts`, `linux-zen`, Manjaro's and CachyOS's kernels) Codify asks pacman which package the running kernel comes from, installs `virtualbox-host-dkms` and that package's headers, and DKMS builds the modules.

On Linux it also adds you to the `vboxusers` group, which VMs need to use your USB devices.

```json
[
  { "type": "virtualbox" },
  {
    "type": "virtualbox-vm",
    "vmName": "Ubuntu",
    "iso": "https://releases.ubuntu.com/26.04/ubuntu-26.04.1-desktop-amd64.iso",
    "account": { "username": "dev", "password": "${{ secrets.user.VM_PASSWORD }}" },
    "memory": 8192
  }
]
```

`extensionPack: true` adds Oracle's Extension Pack, for USB 3 devices, disk encryption and remote display. Its license (PUEL) only allows personal and evaluation use. A company using it needs a license from Oracle, so it's off unless you turn it on, and Codify accepts the license for you only when you do.

## Destroying

Destroying the resource refuses while VirtualBox still has VMs: destroy the [virtualbox-vm](https://codifycli.com/resources/virtualbox-vm) resources first, or delete the VMs in the app. On macOS it runs Oracle's uninstaller from the installer of the version you have. On Linux it removes the package and Oracle's repository (on Arch, the `virtualbox` package and its module package).

## Notes

- Oracle only builds VirtualBox for x86_64 Linux. On ARM Linux use [libvirt](https://codifycli.com/resources/libvirt).
- On Apple silicon, VirtualBox runs ARM guests only: pick ARM installers (`arm64` ISOs).
- With Secure Boot on, Linux won't load VirtualBox's kernel modules until they are signed and the key is enrolled at boot. Codify tells you when that's the case. Until then the app opens but VMs don't start.
- On Linux, VirtualBox and KVM ([libvirt](https://codifycli.com/resources/libvirt)) can get in each other's way when both run VMs at the same time.
