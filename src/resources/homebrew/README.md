# homebrew

[Homebrew](https://brew.sh) is a package manager for macOS that also runs on Linux. It installs command line tools (formulae, like `git` or `jq`) and Mac apps (casks, like Google Chrome or Slack) with one command.

This resource installs Homebrew and the formulae, casks and taps you list.

## How it works

Codify runs the official install script if `brew` is not installed and adds `eval "$(brew shellenv)"` to your shell RC file. It installs formulae and casks using `brew install`, and adds taps using `brew tap`.

The lists are tracked between runs. If you remove a tap, cask or formula from the config, the next apply uninstalls it. Any formulae or casks you installed manually with `brew install` stay installed. If `onlyPlanUserInstalled` is set (the default), packages that Homebrew installed as dependencies are also ignored, so they never show up as changes in the plan.

`codify import homebrew` reads all installed formulae, casks and taps.

## Casks that are already installed

Many GUI apps are installed by dragging them into `/Applications` before Homebrew ever sees them. Installing a cask for the same app fails, so by default Codify skips casks where the app already exists and logs that it did so. If you'd rather fail the apply (useful for surfacing apps that aren't managed by Homebrew), set `skipAlreadyInstalledCasks` to `false`.

## Installing Homebrew into a custom directory

If a Mac is shared by multiple accounts, the accounts run into permission errors when writing to the shared prefix (`/opt/homebrew` on Apple silicon, `/usr/local` on Intel). Setting `directory` installs a separate copy of Homebrew for the current user.

```json
[
  {
    "type": "homebrew",
    "directory": "~/.homebrew",
    "formulae": ["jq", "ripgrep"],
    "casks": ["google-chrome"]
  }
]
```

Homebrew does not officially support custom prefixes. Most formulae have to be built from source there, and some formulae and casks do not work at all.

## Destroying

`codify destroy homebrew` asks which formulae and casks to uninstall, or whether to remove Homebrew itself. Removing Homebrew runs the official uninstall script (or deletes the directory, if you have a custom `directory`), and removes the `shellenv` line from your shell RC file.

## Notes

- Installing Homebrew into the default prefix needs administrator rights, so expect a password prompt on the first apply.
- On macOS, Homebrew needs the Xcode Command Line Tools. Codify adds an `xcode-tools` resource to the plan if your config doesn't have one.
- Find formulae at [formulae.brew.sh/formula](https://formulae.brew.sh/formula/) and casks at [formulae.brew.sh/cask](https://formulae.brew.sh/cask/).
