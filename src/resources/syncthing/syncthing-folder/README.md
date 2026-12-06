# syncthing-folder

[Syncthing](https://syncthing.net) syncs the folders you share with your other devices.

This resource shares one local folder through [Syncthing](https://codifycli.com/resources/syncthing) with the devices you list. Declare one per folder. Part of the [Syncthing group](https://codifycli.com/resources/groups/syncthing).

## How it works

`id` identifies the folder across devices: use the same ID on every device that syncs it. `path` is the local directory, as an absolute path. `devices` lists the device IDs to share with; each one also needs a [syncthing-device](https://codifycli.com/resources/syncthing-device).

```json
[
  { "type": "syncthing" },
  {
    "type": "syncthing-device",
    "deviceId": "ABCDEFG-HIJKLMN-OPQRSTU-VWXYZ12-3456789-ABCDEFG-HIJKLMN-OPQRSTU",
    "deviceName": "laptop"
  },
  {
    "type": "syncthing-folder",
    "id": "photos",
    "label": "Photos",
    "path": "/home/ada/Pictures",
    "folderType": "sendonly",
    "devices": ["ABCDEFG-HIJKLMN-OPQRSTU-VWXYZ12-3456789-ABCDEFG-HIJKLMN-OPQRSTU"]
  }
]
```

`folderType` controls the direction:

- `sendreceive` (default) syncs both ways.
- `sendonly` publishes local changes and ignores remote ones, for a master copy.
- `receiveonly` takes remote changes and never sends local ones, for a backup.
- `receiveencrypted` stores an encrypted copy, for untrusted devices.

`fsWatcherEnabled` (on by default) picks up changes as they happen. `rescanIntervalS` sets how often Syncthing also does a full scan. `maxConflicts` limits how many conflict copies are kept. `paused` stops syncing the folder without removing it.

Destroying the resource removes the folder from Syncthing. The files stay on disk.
