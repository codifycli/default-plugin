# chocolatey

Chocolatey is a package manager for Windows. Instead of downloading installers from websites and clicking through them, you run `choco install git` and Chocolatey downloads and installs the app silently. Its community repository has thousands of packages, including many command line tools and older apps that winget doesn't have.

This resource installs Chocolatey and the packages you list.

## How it works

When Chocolatey is missing, Codify downloads its official install script from `community.chocolatey.org/install.ps1` and runs it as an administrator. Chocolatey installs to `C:\ProgramData\chocolatey` and adds its `bin` folder to the machine Path.

Packages are installed with `choco install <package> --yes --no-progress` and removed with `choco uninstall`, both as an administrator, so Windows asks for permission (UAC). Codify runs `choco.exe` by its full path, so it works right after Chocolatey is installed. Between runs Codify reads the installed packages with `choco list --limit-output`. Package names compare without case. Packages you installed with `choco install` yourself stay installed; removing one from the list uninstalls it.

When a package needs a restart of Windows to finish (exit code 3010 or 1641), the apply still succeeds and Codify tells you to restart.

```json
[
  {
    "type": "chocolatey",
    "packages": ["git", "nodejs-lts", "python", "7zip"]
  }
]
```

## Destroying

`codify destroy chocolatey` asks which packages to remove. Removing Chocolatey itself first uninstalls the packages in your config, then follows Chocolatey's own uninstall steps: it takes the `bin` folder out of the machine and user Path, deletes the `ChocolateyInstall`, `ChocolateyLastPathUpdate` and `ChocolateyToolsLocation` variables, and deletes `C:\ProgramData\chocolatey`. Apps that other packages installed through an installer (in `Program Files`) stay on the machine, while command line tools that lived in Chocolatey's folder are gone. Tools installed to `C:\tools` stay.

## Notes

- Package names are the ids of the community repository: `choco search <name>` or [community.chocolatey.org/packages](https://community.chocolatey.org/packages) shows them.
- Installing and removing packages needs an administrator account.
- For apps winget has, [winget](https://codifycli.com/resources/winget) comes with Windows and needs nothing installed. [Scoop](https://codifycli.com/resources/scoop) installs apps without administrator rights.
