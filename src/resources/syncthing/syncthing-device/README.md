# syncthing-device

[Syncthing](https://syncthing.net) only shares folders with devices it knows. Each device has an ID, and both sides have to add each other.

This resource adds one remote device to [Syncthing](https://codifycli.com/resources/syncthing). Declare one per device. Part of the [Syncthing group](https://codifycli.com/resources/groups/syncthing).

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
