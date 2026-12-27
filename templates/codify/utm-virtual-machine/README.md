A virtual machine (VM) is a second computer in a window on your Mac. It runs an operating system of its own, with its own memory and disk. Anything you do inside the VM stays in the VM, so you can run a Linux desktop next to macOS, test something on Windows, or try software you don’t want to put on your own Mac.

UTM is a free Mac app that runs VMs. On Apple silicon Macs, it uses Apple's virtualization framework to run macOS and Linux at close to full speed. It uses QEMU to run Windows and systems built for a different processor.

This template installs UTM, creates one VM and starts it. It asks what to run in it (Ubuntu Desktop, Ubuntu Server, Arch Linux, macOS, Windows 11 or another Linux ISO), what to call it, how much memory, how many CPU cores and how big a disk it gets, and optionally a folder to keep it in, for example on an external drive.

### Before you apply

The Ubuntu options are for Apple silicon. If you have an Intel Mac, choose "Another Linux ISO" and enter the link to an amd64 ISO. You need Apple silicon to create a macOS VM. Once you install a system in a VM, it can take 30 to 130 GB of disk space, so make sure you have enough space, or specify a folder on another drive.

The official Arch Linux installer is only for Intel and AMD processors. It runs full speed on an Intel Mac, but on Apple silicon UTM emulates the processor, which works but is several times slower. To run Arch fast on Apple silicon, use the aarch64 ISO from [archboot](https://archboot.com) (an unofficial installer). Choose "Another Linux ISO" and select the path to the ISO.

Download the Windows 11 ISO from Microsoft before applying the template: the [regular one](https://www.microsoft.com/software-download/windows11) on an Intel Mac or [Windows 11 for Arm](https://www.microsoft.com/software-download/windows11arm64) on Apple silicon. The template asks for the path of the file since Microsoft's download links expire after a day. Windows runs without a license key but needs one to activate.

### What it does

1. **Installs UTM** with Homebrew, which Codify installs first if it's missing. This also adds `utmctl`, UTM's command line tool. If UTM is already in `/Applications` (from its website or the App Store), it's left alone.
   ```bash
   brew install --cask utm
   ```

2. **Asks macOS for permission to control UTM.** Codify works with UTM through AppleScript, so the first time it does (often already during the plan), macOS shows a dialog asking whether your terminal may control UTM. It can open behind other windows. Click Allow. macOS asks once per terminal app.

3. **Downloads the installer** if you picked Ubuntu or Arch. For Ubuntu Desktop that's the Ubuntu 26.04 arm64 ISO (about 6 GB), and for Arch the newest monthly `archlinux-x86_64.iso`. It's saved in `~/Downloads` (`~` is your home folder), or in the folder you gave. An ISO that's already there is reused.
   ```bash
   curl -o ~/Downloads/ubuntu-26.04.1-desktop-arm64.iso \
     https://cdimage.ubuntu.com/releases/26.04/release/ubuntu-26.04.1-desktop-arm64.iso
   ```

4. **Creates the VM** called "Sandbox" with 8 GB of memory, 4 CPU cores and a 64 GB disk, the ISO in its virtual CD drive and a display. The disk file starts small and only grows as the VM fills it. Codify also gives a Linux VM a keyboard, mouse and sound, like UTM's own New VM wizard does. By hand, you'd create it in UTM's window under Virtualize › Linux. Codify does it in AppleScript:
   ```applescript
   tell application "UTM"
     make new virtual machine with properties {backend:apple, configuration:{name:"Sandbox", memory:8192, cpu cores:4, drives:{{removable:true, source:(POSIX file "/Users/you/Downloads/ubuntu-26.04.1-desktop-arm64.iso")}, {guest size:65536}}, displays:{{dynamic resolution:true}}}}
   end tell
   ```
   Arch and Windows VMs use the `qemu` backend instead. For Windows, Codify sets the VM up the way UTM's Windows wizard does: a TPM with Secure Boot keys (Windows 11 checks for them), the clock in local time, an NVMe disk on Apple silicon, and UTM's guest tools (the network, display and clipboard drivers) in a second CD drive.

   If you gave a folder, Codify has UTM export the new, still empty VM to `<folder>/Sandbox.utm`, delete the original and open the copy in UTM. The drive needs to be plugged in whenever you use the VM.

5. **Installs macOS** instead, if you picked it. UTM downloads the latest macOS your Mac supports (about 15 GB, always to your Mac's own disk) and installs it in the VM, with a 128 GB disk by default. This takes 20 to 60 minutes, so keep your Mac plugged in.

6. **Starts the VM.** Applying the template again starts it if it's off.
   ```bash
   utmctl start Sandbox
   ```
   - **Ubuntu or another Linux:** the installer boots in the VM window and you click through it like on a real computer. When it's done, eject the ISO with the CD/DVD button in UTM's toolbar so the VM starts from its own disk.
   - **Arch:** it boots to a prompt. Type `archinstall` for a guided install, or follow the [Installation guide](https://wiki.archlinux.org/title/Installation_guide). Eject the ISO afterwards.
   - **Windows:** press a key when it says "Press any key to boot from CD or DVD". Setup has no network driver yet, so when it asks for a connection, press Shift+F10 and type `start ms-cxh:localonly` to make a local account. On the desktop, run the installer on the UTM guest tools CD. If the installer shows a black screen, eject the guest tools CD in UTM and restart the VM. [UTM's Windows guide](https://docs.getutm.app/guides/windows/) has more fixes.
   - **macOS:** you go through Setup Assistant to create your account.

### Uninstalling

`codify uninstall @codify/utm-virtual-machine` shuts down the VM and deletes it with everything inside it, including when it's on another drive. This is irreversible, so make sure to copy out anything you want to keep. It also uninstalls UTM. It leaves downloaded ISOs in `~/Downloads` (or your folder).
