# windows-features

Windows comes with optional features that are off until you turn them on in "Turn Windows features on or off": Hyper-V, the Virtual Machine Platform that WSL 2 and Docker Desktop run on, the Windows Subsystem for Linux, Windows containers, .NET Framework 3.5, IIS and more. Many of them need a restart before they work.

This resource turns on the features you list and asks Codify to restart Windows when a feature needs it.

## How it works

Codify reads which features are on with `Get-CimInstance Win32_OptionalFeature`, which works without administrator rights, so a plan doesn't ask for them. Names compare without case.

A feature is turned on with `Enable-WindowsOptionalFeature -Online -All -NoRestart` as an administrator, so Windows asks for permission (UAC); `-All` also turns on the features it depends on. When Windows says it must restart to finish, Codify asks for a restart: the apply stops after this resource, and the rest of the config is applied once Windows is back. Removing a feature from the list turns it off with `Disable-WindowsOptionalFeature`, which can ask for a restart too.

```json
[
  {
    "type": "windows-features",
    "features": ["Microsoft-Windows-Subsystem-Linux", "VirtualMachinePlatform", "Microsoft-Hyper-V-All"]
  }
]
```

## Destroying

`codify destroy windows-features` asks which features to turn off. Windows itself is never removed. Features you turned on yourself stay on.

## Notes

- `Get-WindowsOptionalFeature -Online` (as an administrator) lists every feature name of your edition. Some, like Hyper-V and Containers, only exist on Pro, Enterprise and Education.
- Hyper-V and the Virtual Machine Platform need virtualization turned on in your computer's firmware settings.
- The [wsl](https://codifycli.com/resources/wsl) resource turns on what WSL needs by itself.
