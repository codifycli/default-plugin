# scoop

Scoop is a command line installer for Windows. It installs apps into your user folder, so it needs no administrator rights and doesn't show installers or UAC prompts, and it puts small launchers (shims) for them on your Path. Apps come from buckets, git repositories of app manifests: `main` holds command line tools, `extras` holds desktop apps, and anyone can publish a bucket of their own.

This resource installs Scoop, adds the buckets you list and installs your apps.

## How it works

When Scoop is missing, Codify downloads Scoop's install script and runs it as you. Scoop installs to `%USERPROFILE%\scoop` (or `$env:SCOOP` when you set it) and adds its `shims` folder to your user Path, so open a new PowerShell window afterwards. If Codify runs as an administrator, the script is started with `-RunAsAdmin`, which it otherwise refuses.

Buckets are added with `scoop bucket add`. A known bucket only needs its name (`extras`, `nerd-fonts`, `versions`); any other bucket takes a name and a git url. Scoop clones buckets with git, so Codify installs git with Scoop first when it's missing. Apps are installed with `scoop install` and removed with `scoop uninstall`. An app can name its bucket (`extras/vscode`) or a version (`nodejs@20.11.0`); either way it is matched by its name, so `extras/vscode` is installed once.

Between runs Codify reads the buckets and apps from `scoop export`. Apps you installed with `scoop install` yourself stay installed; removing one from the list uninstalls it.

```json
[
  {
    "type": "scoop",
    "buckets": ["extras", "nerd-fonts", { "name": "mine", "url": "https://github.com/me/scoop-bucket" }],
    "apps": ["git", "ripgrep", "extras/vscode", "nerd-fonts/JetBrainsMono-NF"]
  }
]
```

## Destroying

`codify destroy scoop` asks which apps or buckets to remove. Removing Scoop itself runs Scoop's own uninstaller (what `scoop uninstall scoop` does, with its question answered): every app Scoop installed is uninstalled, the shims folder leaves your Path, and the Scoop folder is deleted except `persist`, where apps keep their settings and data. Delete `%USERPROFILE%\scoop\persist` by hand if you don't want them back.

## Notes

- `scoop search <name>` or [scoop.sh](https://scoop.sh) shows the apps and the bucket each one is in.
- [winget](https://codifycli.com/resources/winget) and [chocolatey](https://codifycli.com/resources/chocolatey) install apps for the whole machine instead.
