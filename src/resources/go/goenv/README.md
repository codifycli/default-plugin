# goenv

[goenv](https://github.com/go-nv/goenv) is a version manager for Go. It installs several Go versions side by side and switches between them per project or for your whole user, which helps when projects need different Go releases.

This resource installs goenv, installs the Go versions you list, sets the global one and installs Go programs with `go install`.

## How it works

On macOS, goenv is installed with Homebrew. On Linux, Codify clones it from GitHub into `~/.goenv`. Either way, the lines that load goenv are added to your shell RC file.

- `goVersions` are installed with `goenv install`. The `latest` keyword tracks the newest release, and each apply installs it when a newer one is out (older installs are kept). `lts` isn't supported.
- `global` sets the default Go version and accepts `latest` too. Codify uses `goenv use --global` with goenv 3 (what Homebrew installs) and `goenv global` with goenv 2.
- `packages` are installed with `go install` using the global Go version. Use the full module path with a version, as `go install` expects. Codify then runs `goenv rehash`, so goenv's shims find the new programs in a new terminal.

```json
[
  {
    "type": "goenv",
    "goVersions": ["latest"],
    "global": "latest",
    "packages": [
      "golang.org/x/tools/gopls@latest",
      "github.com/go-delve/delve/cmd/dlv@latest"
    ]
  }
]
```

Removing a version or a package from its list uninstalls it on the next apply (packages are removed by deleting their binary). Anything you installed with goenv or `go install` by hand stays.

## Destroying

`codify destroy goenv` asks which Go versions and packages to uninstall, or whether to remove goenv itself. Removing goenv deletes `~/.goenv` (every Go version goes with it) and removes the goenv lines from your shell RC file.

## Notes

- goenv 3 installs a few default tools (gopls, golangci-lint, staticcheck, delve) after each Go install. That comes from goenv's own `goenv tools` settings, not from `packages`; turn it off there if you don't want it.
- Programs are installed into `GOBIN`, or `$GOPATH/bin` when `GOBIN` isn't set. Make sure that directory is on your PATH; the [path](https://codifycli.com/resources/path) resource can add it.
