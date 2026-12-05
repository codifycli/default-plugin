# tart-vm

Creates a [Tart](../README.md) virtual machine from an OCI image and sets its CPU count, memory, display size and disk size. macOS only.

## How it works

Codify clones `sourceName` to a local VM named `localName` with `tart clone`, then applies the hardware settings with `tart set`:

```json
[
  { "type": "tart", "os": ["macOS"] },
  {
    "type": "tart-vm",
    "os": ["macOS"],
    "sourceName": "ghcr.io/cirruslabs/macos-sequoia-xcode:latest",
    "localName": "ci-runner",
    "cpu": 6,
    "memory": 16384,
    "display": "1920x1200",
    "diskSize": 120
  }
]
```

- `memory` is in MB.
- `display` is `<width>x<height>`.
- `diskSize` is in GB and can only grow. Tart can't shrink a disk.

Changing a setting updates the VM with `tart set` while it's stopped. Destroying the resource deletes the VM.

## Notes

- Start the VM with `tart run <localName>`.
