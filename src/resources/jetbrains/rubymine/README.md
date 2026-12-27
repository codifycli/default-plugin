# rubymine

[RubyMine](https://www.jetbrains.com/ruby/) is the JetBrains IDE for Ruby and Rails. It includes code navigation, refactoring, a debugger and test runners built in, just like the other JetBrains IDEs.

This resource installs RubyMine with configurable plugins and memory settings.

## How it works

On macOS, RubyMine is installed with the `rubymine` Homebrew cask. On Linux, RubyMine is installed with `snap install rubymine --classic` (installing `snapd` first, if needed). On Arch, which doesn't have snapd in the official repositories, Codify instead downloads the Linux tarball from JetBrains, verifies its SHA-256, unpacks it into `/opt/jetbrains/rubymine`, links `rubymine` into `/usr/local/bin`, and adds a launcher entry.

- `plugins` are installed from the [JetBrains Marketplace](https://plugins.jetbrains.com) by ID. Find a plugin's ID on its Marketplace page under Additional Information. Removing a plugin from the list uninstalls it on the next apply.
- `jvmMaxHeapSize` and `jvmMinHeapSize` set `-Xmx` and `-Xms` in the IDE's `.vmoptions` file. Raise the maximum for large projects.
- `settingsZip` imports a settings archive (an absolute path) exported from another machine (File › Manage IDE Settings › Export Settings) when the IDE is first installed: keymaps, code styles, inspections and so on. Set `importSettings` to `false` to skip the import without removing the path.

```json
[
  {
    "type": "rubymine",
    "plugins": ["com.github.copilot", "Docker"],
    "jvmMaxHeapSize": "4096m",
    "settingsZip": "/Users/ada/Dropbox/jetbrains/rubymine-settings.zip"
  }
]
```

When you destroy the resource, the IDE is uninstalled and the memory settings that Codify wrote are removed.

## Notes

- RubyMine only lets one instance run at a time, and plugins can't be installed while it's open. Close it before applying.
- Sign in and activate a license in the IDE after the first launch. Codify doesn't manage JetBrains accounts or licenses.
- The other JetBrains IDEs ([intellij-idea](https://codifycli.com/resources/intellij-idea), [pycharm](https://codifycli.com/resources/pycharm), [webstorm](https://codifycli.com/resources/webstorm) and the rest) work the same way.
