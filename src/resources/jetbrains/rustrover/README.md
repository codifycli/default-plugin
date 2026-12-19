# rustrover

[RustRover](https://www.jetbrains.com/rust/) is JetBrains' IDE for Rust. Like the other JetBrains IDEs, it comes with code navigation, refactoring, a debugger and test runners built in.

This resource installs RustRover with the plugins and memory settings you choose.

## How it works

On macOS, RustRover is installed with the `rustrover` Homebrew cask. On Linux, it's installed with `snap install rustrover --classic` (Codify installs `snapd` first if needed). On Arch, where snapd isn't in the official repositories, Codify downloads JetBrains' Linux tarball instead, checks its SHA-256, unpacks it into `/opt/jetbrains/rustrover`, links `rustrover` into `/usr/local/bin` and adds a launcher entry.

- `plugins` are installed from the [JetBrains Marketplace](https://plugins.jetbrains.com) by ID. Find a plugin's ID on its Marketplace page under Additional Information. Removing a plugin from the list uninstalls it on the next apply.
- `jvmMaxHeapSize` and `jvmMinHeapSize` set `-Xmx` and `-Xms` in the IDE's `.vmoptions` file. Raise the maximum for large projects.
- `settingsZip` imports a settings archive (an absolute path) exported from another machine (File › Manage IDE Settings › Export Settings) when the IDE is first installed: keymaps, code styles, inspections and so on. Set `importSettings` to `false` to skip the import without removing the path.

```json
[
  {
    "type": "rustrover",
    "plugins": ["com.github.copilot", "Docker"],
    "jvmMaxHeapSize": "4096m",
    "settingsZip": "/Users/ada/Dropbox/jetbrains/rustrover-settings.zip"
  }
]
```

Destroying the resource uninstalls the IDE and removes the memory settings Codify wrote.

## Notes

- RustRover only lets one instance run at a time, and plugins can't be installed while it's open. Close it before applying.
- Sign in and activate a license in the IDE after the first launch. Codify doesn't manage JetBrains accounts or licenses.
- The other JetBrains IDEs ([intellij-idea](https://codifycli.com/resources/intellij-idea), [pycharm](https://codifycli.com/resources/pycharm), [webstorm](https://codifycli.com/resources/webstorm) and the rest) work the same way.
