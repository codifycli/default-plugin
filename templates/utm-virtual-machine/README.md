A virtual machine (VM) is a second computer that runs in a window on your Mac, with its own operating system, memory and disk. Whatever you do inside it stays inside it, so it's a good place to keep a Linux desktop next to macOS, test something on Windows, or try software you don't want on your own Mac.

UTM is a free Mac app for running VMs. On Apple silicon Macs it uses Apple's own virtualization framework, so Linux and macOS run at close to full speed. For Windows, and for systems built for another processor, it uses QEMU.

This template installs UTM, creates one VM and starts it. It asks what to run in it (Ubuntu Desktop, Ubuntu Server, Arch Linux, macOS, Windows 11 or another Linux ISO), what to call it, how much memory, how many CPU cores and how big a disk it gets, and optionally a folder to keep it in, for example on an external drive.

### Before you apply

The Ubuntu choices are built for Apple silicon. On an Intel Mac, pick "Another Linux ISO" and give the link to an amd64 ISO. A macOS VM needs Apple silicon. A VM takes 30 to 130 GB of disk once a system is installed in it, so check you have the room, or give a folder on another drive.

Arch Linux's official installer only exists for Intel and AMD processors. It runs at full speed on an Intel Mac, and on Apple silicon UTM emulates the processor, which works but is several times slower. For a fast Arch on Apple silicon, download the aarch64 ISO from [archboot](https://archboot.com) (an unofficial installer) and pick "Another Linux ISO" with its path.

For Windows 11, download the ISO from Microsoft before you apply: [Windows 11 for Arm](https://www.microsoft.com/software-download/windows11arm64) on Apple silicon, or the [regular one](https://www.microsoft.com/software-download/windows11) on an Intel Mac. Microsoft's download links expire after a day, so the template asks for the path of the file. Windows runs without a license key, but you need one to activate it.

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

   If you gave a folder, Codify then has UTM export the new, still empty VM to `<folder>/Sandbox.utm`, deletes the original and opens the copy in UTM. The drive has to be plugged in whenever you use the VM.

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

`codify uninstall @codify/utm-virtual-machine` turns the VM off and deletes it with everything inside it, also when it's on another drive. There's no undo, so copy out anything you want to keep first. It then uninstalls UTM. Downloaded ISOs stay in `~/Downloads` (or your folder).
