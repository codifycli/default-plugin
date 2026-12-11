# curl

curl is a command line tool for downloading things over HTTP. Many developer tools install themselves with a one line script, `curl -fsSL https://... | sh`, and those scripts usually call curl again to fetch the tool. Most Linux desktops have it, but minimal installs (Ubuntu and Debian server images, containers, fresh VMs) often don't.

This resource installs curl with the system package manager. Linux only: macOS always has `/usr/bin/curl`.

## How it works

Codify runs `command -v curl` to see whether it's there, and installs the `curl` package (apt, dnf, yum, pacman...) when it isn't. There's nothing to configure.

You rarely need to declare it. Resources that run an install script on Linux require it, such as [nvm](https://codifycli.com/resources/nvm), [homebrew](https://codifycli.com/resources/homebrew), [rust](https://codifycli.com/resources/rust), [uv](https://codifycli.com/resources/uv) and [claude-code](https://codifycli.com/resources/claude-code). Codify adds `curl` to the plan when one of them is in your config, and installs it before them. When curl is already installed, it shows as no change.

```json
[
  { "type": "curl", "os": ["linux"] },
  { "type": "nvm", "global": "lts", "nodeVersions": ["lts"], "os": ["linux"] }
]
```

## Destroying

Destroying this resource does nothing. Package managers, update tools and other software on the system use curl, so Codify leaves it installed.

## Notes

- Installing needs administrator rights, so Codify asks for your sudo password if it doesn't have it yet.
- Codify downloads files itself (without curl) where it can. curl is only needed for the install scripts.
