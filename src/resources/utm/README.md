# utm

[UTM](https://mac.getutm.app) is a free Mac app that runs other operating systems in a window. On Apple silicon it uses Apple Virtualization, the same framework as Apple's own tools, so macOS and ARM Linux guests run at close to native speed. For anything else it falls back to QEMU, which can emulate other CPUs, so you can still boot x86 Linux or an old Windows on an M-series Mac, only slower. People use it to keep a Linux desktop next to macOS, or to try software on a Mac that isn't their own.

This resource installs the UTM app and its `utmctl` command line tool. macOS only. Part of the [UTM group](https://codifycli.com/resources/groups/utm).

## How it works

Codify installs the `utm` Homebrew cask, which puts `UTM.app` in `/Applications` and links `utmctl` into Homebrew's `bin` folder. If `UTM.app` is already there (from the website or the App Store), Codify leaves it alone.

```json
[
  { "type": "utm", "os": ["macOS"] },
  {
    "type": "utm-vm",
    "vmName": "Ubuntu",
    "iso": "https://cdimage.ubuntu.com/releases/26.04/release/ubuntu-26.04.1-desktop-arm64.iso",
    "memory": 8192,
    "running": true,
    "os": ["macOS"]
  }
]
```

To create virtual machines, add [utm-vm](https://codifycli.com/resources/utm-vm) entries.

## Destroying

Destroying the resource uninstalls the cask, or deletes `UTM.app` when it wasn't installed with Homebrew. Your virtual machines stay in `~/Library/Containers/com.utmapp.UTM` and show up again if you reinstall UTM. Destroy the `utm-vm` resources first if you want them gone too.

## Notes

- UTM needs macOS 12 or later. macOS guests need a Mac with Apple silicon.
- [Tart](https://codifycli.com/resources/tart) also runs macOS and Linux VMs on Apple silicon. It has no app window and pulls images from registries, which suits CI runners better. UTM is the friendlier one for VMs you sit in front of.
