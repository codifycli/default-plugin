# intellij-idea

Installs [JetBrains IntelliJ IDEA](https://www.jetbrains.com/idea/), the JetBrains IDE for Java, Kotlin and other JVM languages, with the plugins and memory settings you choose.

## How it works

On macOS, IntelliJ IDEA is installed with the `intellij-idea` Homebrew cask. On Linux, it's installed with `snap install intellij-idea-community --classic` (Codify installs `snapd` first if needed).

- `plugins` are installed from the [JetBrains Marketplace](https://plugins.jetbrains.com) by ID. Find a plugin's ID on its Marketplace page under Additional Information. Removing a plugin from the list uninstalls it on the next apply.
- `jvmMaxHeapSize` and `jvmMinHeapSize` set `-Xmx` and `-Xms` in the IDE's `.vmoptions` file. Raise the maximum for large projects.
- `settingsZip` imports a settings archive (an absolute path) exported from another machine (File › Manage IDE Settings › Export Settings) when the IDE is first installed: keymaps, code styles, inspections and so on. Set `importSettings` to `false` to skip the import without removing the path.

```json
[
  {
    "type": "intellij-idea",
    "plugins": ["com.github.copilot", "Docker"],
    "jvmMaxHeapSize": "4096m",
    "settingsZip": "/Users/ada/Dropbox/jetbrains/intellij-idea-settings.zip"
  }
]
```

Destroying the resource uninstalls the IDE and removes the memory settings Codify wrote.

## Notes

- IntelliJ IDEA only lets one instance run at a time, and plugins can't be installed while it's open. Close it before applying.
- Sign in and activate a license in the IDE after the first launch. Codify doesn't manage JetBrains accounts or licenses.
- The other JetBrains IDEs ([goland](../goland/README.md), [pycharm](../pycharm/README.md), [webstorm](../../webstorm/README.md) and the rest) work the same way.
