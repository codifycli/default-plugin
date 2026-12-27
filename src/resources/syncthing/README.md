# syncthing

[Syncthing](https://syncthing.net) is an open source tool that syncs folders between your own devices directly, without going through a cloud service. It runs in the background and encrypts everything it sends.

This resource installs Syncthing, configures its background service and sets its options. Part of the [Syncthing group](https://codifycli.com/resources/groups/syncthing).

## How it works

Syncthing is installed with Homebrew on macOS, and on Linux it depends on the distribution:

- Debian and Ubuntu: Codify adds Syncthing's apt repository and installs it from there.
- Fedora: the `syncthing` package from Fedora's own repositories, with dnf.
- Arch and Arch-based distributions: the `syncthing` package from Arch's repositories, with pacman.
- RHEL, Rocky Linux, AlmaLinux and CentOS Stream 10: Codify enables [EPEL](https://docs.fedoraproject.org/en-US/epel/) and installs the package from there. EPEL stays enabled afterwards.
- Versions 8 and 9 of those, where EPEL has no Syncthing package: Codify downloads the latest stable release from syncthing.net, checks its SHA-256 checksum and installs it to `/usr/local/bin/syncthing`, with the systemd user unit from the release in `/etc/systemd/user/`. If `syncthing` is already available from dnf (another repository you set up), Codify uses that instead.

By default, Syncthing runs at login as a background service (`launchAtStartup`): a systemd user service on Linux, `brew services` on macOS.

The other options use Syncthing's REST API to change Syncthing's settings:

- `guiAddress`: where the web GUI and API listen (`127.0.0.1:8384` by default).
- `globalAnnounceEnabled`, `localAnnounceEnabled`, `relaysEnabled` and `natEnabled`: how devices find and reach each other. Turn them off for a LAN-only setup.
- `maxSendKbps` and `maxRecvKbps`: bandwidth limits in KiB/s (`0` means unlimited).
- `startBrowser`: whether the GUI opens in the browser when Syncthing starts.
- `urAccepted`: usage reporting consent. Set `-1` to opt out.

Complete setup for one device and one folder:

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

Destroying the resource will stop the service and uninstall Syncthing. Your synced folders will remain on disk.

## Related resources

- [syncthing-device](https://codifycli.com/resources/syncthing-device) adds a device to sync with.
- [syncthing-folder](https://codifycli.com/resources/syncthing-folder) shares a folder with devices.

## Notes

- On RHEL 8 and 9 the release binary stays at the version that was installed: dnf doesn't manage it, and Syncthing can't replace a binary owned by root. Destroy and apply the resource again to get the latest release.
- Syncing needs both sides. On the other device, add this device's ID (shown in the GUI, or with `syncthing --device-id`) and accept the shared folder, or set `autoAcceptFolders` there.
