# syncthing

[Syncthing](https://syncthing.net) keeps folders in sync between your own devices, directly and without a cloud service in between. It's open source, runs in the background and encrypts everything it sends.

This resource installs Syncthing, configures its background service and sets its options. Part of the [Syncthing group](https://codifycli.com/resources/groups/syncthing).

## How it works

On macOS, Syncthing is installed with Homebrew. On Linux, Codify adds Syncthing's apt repository and installs it from there. With `launchAtStartup` (on by default), Syncthing runs at login as a background service: `brew services` on macOS, a systemd user service on Linux.

The other options change Syncthing's own settings through its REST API:

- `guiAddress`: where the web GUI and API listen (`127.0.0.1:8384` by default).
- `globalAnnounceEnabled`, `localAnnounceEnabled`, `relaysEnabled` and `natEnabled`: how devices find and reach each other. Turn them off for a LAN-only setup.
- `maxSendKbps` and `maxRecvKbps`: bandwidth limits in KiB/s (`0` means unlimited).
- `startBrowser`: whether the GUI opens in the browser when Syncthing starts.
- `urAccepted`: usage reporting consent. Set `-1` to opt out.

A full setup with one device and one folder:

```json
[
  { "type": "syncthing", "startBrowser": false, "urAccepted": -1 },
  {
    "type": "syncthing-device",
    "deviceId": "ABCDEFG-HIJKLMN-OPQRSTU-VWXYZ12-3456789-ABCDEFG-HIJKLMN-OPQRSTU",
    "deviceName": "desktop"
  },
  {
    "type": "syncthing-folder",
    "id": "notes",
    "path": "/Users/ada/Notes",
    "devices": ["ABCDEFG-HIJKLMN-OPQRSTU-VWXYZ12-3456789-ABCDEFG-HIJKLMN-OPQRSTU"]
  }
]
```

Destroying the resource stops the service and uninstalls Syncthing. Synced folders stay on disk.

## Related resources

- [syncthing-device](https://codifycli.com/resources/syncthing-device) adds a device to sync with.
- [syncthing-folder](https://codifycli.com/resources/syncthing-folder) shares a folder with devices.

## Notes

- Syncing needs both sides. On the other device, add this device's ID (shown in the GUI, or with `syncthing --device-id`) and accept the shared folder, or set `autoAcceptFolders` there.
