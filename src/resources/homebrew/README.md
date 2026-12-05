# homebrew

[Homebrew](https://brew.sh) is the most popular package manager for macOS, and it also runs on Linux. It installs command line tools (formulae, like `git` or `jq`) and Mac apps (casks, like Google Chrome or Slack) with one command.

This resource installs Homebrew and the formulae, casks and taps you list.

## How it works

If `brew` isn't installed, Codify runs the official install script and adds `eval "$(brew shellenv)"` to your shell RC file. Formulae and casks are then installed with `brew install`, and taps are added with `brew tap`.

The lists are tracked between runs. When you remove a formula, cask or tap from the config, the next apply uninstalls it. Formulae and casks you installed with `brew install` by hand stay installed. With `onlyPlanUserInstalled` (on by default), packages Homebrew pulled in as dependencies are ignored as well, so they never show up as changes in the plan.

`codify import homebrew` reads every formula, cask and tap that is currently installed.

## Casks that are already installed

Many GUI apps get installed by dragging them into `/Applications` before Homebrew ever sees them. Installing the same cask on top fails, so by default Codify skips casks whose app already exists and logs that it did. Set `skipAlreadyInstalledCasks` to `false` to fail the apply instead, which is useful when you want to know about apps that aren't managed by Homebrew.

## Installing Homebrew into a custom directory

On a Mac shared by several accounts, everyone writes to the same prefix (`/opt/homebrew` on Apple silicon, `/usr/local` on Intel) and the accounts run into permission errors. Setting `directory` installs a separate copy of Homebrew for the current user:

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

Homebrew doesn't officially support custom prefixes. Most formulae have to be built from source there, and some formulae and casks don't work at all.

## Destroying

`codify destroy homebrew` asks which formulae and casks to uninstall, or whether to remove Homebrew itself. Removing Homebrew runs the official uninstall script (or deletes the directory, for a custom `directory`) and removes the `shellenv` line from your shell RC file.

## Notes

- Installing Homebrew into the default prefix needs administrator rights, so expect a password prompt on the first apply.
- On macOS, Homebrew needs the Xcode Command Line Tools. Codify adds an `xcode-tools` resource to the plan if your config doesn't have one.
- Find formulae at [formulae.brew.sh/formula](https://formulae.brew.sh/formula/) and casks at [formulae.brew.sh/cask](https://formulae.brew.sh/cask/).
