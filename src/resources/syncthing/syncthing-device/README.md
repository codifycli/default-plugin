# syncthing-device

Adds a remote device to [Syncthing](../README.md), so folders can be shared with it. Declare one per device.

## How it works

Devices are identified by their Syncthing device ID, which the other device shows in its GUI (Actions › Show ID) or with `syncthing --device-id`.

```json
[
  { "type": "syncthing" },
  {
    "type": "syncthing-device",
    "deviceId": "ABCDEFG-HIJKLMN-OPQRSTU-VWXYZ12-3456789-ABCDEFG-HIJKLMN-OPQRSTU",
    "deviceName": "home-server",
    "addresses": ["tcp://192.168.1.20:22000", "dynamic"],
    "autoAcceptFolders": true
  }
]
```

- `addresses` defaults to `["dynamic"]`, which finds the device through discovery. Add a fixed address when discovery is turned off or slow.
- `autoAcceptFolders` accepts folders that device shares with you without asking.
- `paused` stops syncing with the device without removing it.
- `compression` is `metadata` by default; `always` helps on slow links, `never` saves CPU on fast ones.
- `maxSendKbps` and `maxRecvKbps` limit bandwidth to this device only.

Changing an option updates the device. Destroying the resource removes it from Syncthing.

## Notes

- The other device has to add this one too before they connect.
