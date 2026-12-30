# winget

winget is the Windows Package Manager, a command line tool from Microsoft that comes with Windows 10 and 11 as part of App Installer. It installs apps and developer tools from a community repository of thousands of packages, so `winget install Git.Git` replaces downloading an installer and clicking through it.

This resource installs the packages you list with winget.

## How it works

Each package is a winget id, the exact name winget uses for it. `winget search <name>` shows the id in its second column, for example `Microsoft.VisualStudioCode` for VS Code. Ids are not case sensitive.

Codify installs each missing package with `winget install --id <id> --exact --silent` and accepts the package and source agreements for you, so nothing waits for a click. Some installers ask Windows for administrator rights, and Windows shows its own prompt for those. When an installer says it needs a restart to finish, Codify asks for one at the end of the apply.

To detect what is installed, Codify runs `winget export` and then reads the output file to get the exact id of every package winget can match to its sources. Removing a package from the list uninstalls it on the next apply with `winget uninstall`. Apps you installed yourself and never listed stay installed.

```json
[
  {
    "type": "winget",
    "packages": ["Git.Git", "Microsoft.VisualStudioCode", "Microsoft.WindowsTerminal", "Python.Python.3.12"]
  }
]
```

## Destroying

winget is part of Windows and is never removed. `codify destroy winget` asks which of the listed packages you want to uninstall.

## Notes

- If `winget` isn't found, install or update App Installer from the Microsoft Store. Windows Server and some trimmed down Windows images don't include it.
- Packages are installed in the scope winget picks for each one (for you or for every user of the machine). An installer for every user asks for administrator rights.
- `winget search <name>` finds packages and their ids, and `winget show <id>` describes one.
- [wsl](https://codifycli.com/resources/wsl) installs a Linux distribution next to the Windows apps.
