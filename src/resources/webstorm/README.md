# webstorm

[WebStorm](https://www.jetbrains.com/webstorm/) is a JavaScript and TypeScript IDE from JetBrains. It has built-in code navigation, refactoring, a debugger and test runners, and support for frameworks such as React, Vue and Angular.

Installs WebStorm with your choice of plugins and memory settings.

## How it works

WebStorm is installed using the `webstorm` Homebrew cask on macOS and `snap install webstorm --classic` on Linux (installing `snapd` first if needed). On Arch, where snapd isn't available in the official repositories, Codify downloads JetBrains' Linux tarball, verifies its SHA-256, unpacks it to `/opt/jetbrains/webstorm`, links `webstorm` into `/usr/local/bin` and adds a launcher entry.

- `plugins` are installed from the [JetBrains Marketplace](https://plugins.jetbrains.com) by ID. Find a plugin's ID on its Marketplace page under Additional Information. Removing a plugin from the list uninstalls it on the next apply.
- `jvmMaxHeapSize` and `jvmMinHeapSize` set `-Xmx` and `-Xms` in the IDE's `.vmoptions` file. Raise the maximum for large projects.
- `settingsZip` imports a settings archive (an absolute path) exported from another machine (File › Manage IDE Settings › Export Settings) when the IDE is first installed: keymaps, code styles, inspections and so on. Set `importSettings` to `false` to skip the import without removing the path.

```json
[
  {
    "type": "webstorm",
    "plugins": ["com.github.copilot", "Docker"],
    "jvmMaxHeapSize": "4096m",
    "settingsZip": "/Users/ada/Dropbox/jetbrains/webstorm-settings.zip"
  }
]
```

When you destroy the resource, the IDE is uninstalled and the memory settings written by Codify are removed.

## Notes

- WebStorm only lets one instance run at a time, and plugins can't be installed while it's open. Close it before applying.
- Sign in and activate a license in the IDE after the first launch. Codify doesn't manage JetBrains accounts or licenses.
- The other JetBrains IDEs ([intellij-idea](https://codifycli.com/resources/intellij-idea), [pycharm](https://codifycli.com/resources/pycharm) and the rest) work the same way.
