# rider

[Rider](https://www.jetbrains.com/rider/) is a .NET and C# IDE from JetBrains. It comes with the same code navigation, refactoring, debugger and test runners as other JetBrains IDEs.

This resource installs Rider with the plugins and memory settings you choose.

## How it works

Rider is installed on macOS via the `rider` Homebrew cask. On Linux, Rider is installed via `snap install rider --classic` (Codify installs `snapd` first, if needed). On Arch, where snapd is not available in the official repositories, Codify instead downloads JetBrains' Linux tarball, verifies its SHA-256, extracts it to `/opt/jetbrains/rider`, creates a `rider` symlink in `/usr/local/bin` and a launcher entry.

- `plugins` are installed from the [JetBrains Marketplace](https://plugins.jetbrains.com) by ID. Find a plugin's ID on its Marketplace page under Additional Information. Removing a plugin from the list uninstalls it on the next apply.
- `jvmMaxHeapSize` and `jvmMinHeapSize` set `-Xmx` and `-Xms` in the IDE's `.vmoptions` file. Raise the maximum for large projects.
- `settingsZip` imports a settings archive (an absolute path) exported from another machine (File › Manage IDE Settings › Export Settings) when the IDE is first installed: keymaps, code styles, inspections and so on. Set `importSettings` to `false` to skip the import without removing the path.

```json
[
  {
    "type": "rider",
    "plugins": ["com.github.copilot", "Docker"],
    "jvmMaxHeapSize": "4096m",
    "settingsZip": "/Users/ada/Dropbox/jetbrains/rider-settings.zip"
  }
]
```

The IDE is uninstalled and Codify's memory settings are removed when the resource is destroyed.

## Notes

- Rider only lets one instance run at a time, and plugins can't be installed while it's open. Close it before applying.
- Sign in and activate a license in the IDE after the first launch. Codify doesn't manage JetBrains accounts or licenses.
- The other JetBrains IDEs ([intellij-idea](https://codifycli.com/resources/intellij-idea), [pycharm](https://codifycli.com/resources/pycharm), [webstorm](https://codifycli.com/resources/webstorm) and the rest) work the same way.
