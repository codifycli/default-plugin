# pycharm

[PyCharm](https://www.jetbrains.com/pycharm/) is JetBrains' IDE for Python. It includes built-in support for code navigation, refactoring, a debugger and test runners.

Installs PyCharm with your chosen plugins and memory settings.

## How it works

On macOS, Codify installs PyCharm using the `pycharm` Homebrew cask. On Linux, Codify uses `snap install pycharm-community --classic` (installing `snapd` first if needed). On Arch, where snapd isn't in the official repositories, Codify instead downloads JetBrains' Linux tarball, verifies its SHA-256, unpacks it into `/opt/jetbrains/pycharm-community`, creates a symlink to the `pycharm-community` binary in `/usr/local/bin`, and adds a launcher entry. This installs the current PyCharm release, as JetBrains merged the Community edition into it after 2025.3.

- `plugins` are installed from the [JetBrains Marketplace](https://plugins.jetbrains.com) by ID. Find a plugin's ID on its Marketplace page under Additional Information. Removing a plugin from the list uninstalls it on the next apply.
- `jvmMaxHeapSize` and `jvmMinHeapSize` set `-Xmx` and `-Xms` in the IDE's `.vmoptions` file. Raise the maximum for large projects.
- `settingsZip` imports a settings archive (an absolute path) exported from another machine (File › Manage IDE Settings › Export Settings) when the IDE is first installed: keymaps, code styles, inspections and so on. Set `importSettings` to `false` to skip the import without removing the path.

```json
[
  {
    "type": "pycharm",
    "plugins": ["com.github.copilot", "Docker"],
    "jvmMaxHeapSize": "4096m",
    "settingsZip": "/Users/ada/Dropbox/jetbrains/pycharm-settings.zip"
  }
]
```

Destroying the resource uninstalls the IDE and removes memory settings written by Codify.

## Notes

- PyCharm only lets one instance run at a time, and plugins can't be installed while it's open. Close it before applying.
- Sign in and activate a license in the IDE after the first launch. Codify doesn't manage JetBrains accounts or licenses.
- The other JetBrains IDEs ([intellij-idea](https://codifycli.com/resources/intellij-idea), [goland](https://codifycli.com/resources/goland), [webstorm](https://codifycli.com/resources/webstorm) and the rest) work the same way.
