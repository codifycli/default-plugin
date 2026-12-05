# tart

Installs [Tart](https://tart.run), Cirrus Labs' tool for running macOS and Linux virtual machines on Apple silicon, and pulls the VM images you list. macOS only.

## How it works

Codify installs Tart with Homebrew. Each entry in `clone` is pulled from an OCI registry with `tart clone`. An entry is either the image reference, which also becomes the local name, or an object with a `sourceName` and a local `name`:

```json
[
  {
    "type": "tart",
    "os": ["macOS"],
    "tartHome": "/Volumes/External/tart",
    "clone": [
      { "sourceName": "ghcr.io/cirruslabs/macos-sequoia-base:latest", "name": "sequoia" },
      "ghcr.io/cirruslabs/ubuntu:latest"
    ]
  }
]
```

Removing an image from `clone` deletes it on the next apply. Images you cloned yourself are left alone.

`tartHome` moves Tart's storage, which holds every VM and image, to another directory, for example an external drive. Codify sets `TART_HOME` in your shell RC file.

Destroying the resource uninstalls Tart and removes the `TART_HOME` line. VMs and images in Tart's storage stay.

## Notes

- macOS images are 20 to 60 GB. Make sure there's room in Tart's storage before cloning.
- To set a VM's CPU, memory, display or disk size, use [tart-vm](tart-vm/README.md).
