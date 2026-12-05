# goenv

[goenv](https://github.com/go-nv/goenv) is a version manager for Go. It installs several Go versions side by side and switches between them per project or for your whole user, which helps when projects need different Go releases.

This resource installs goenv, installs the Go versions you list, sets the global one and installs Go programs with `go install`.

## How it works

On macOS, goenv is installed with Homebrew. On Linux, Codify clones it from GitHub into `~/.goenv`. Either way, the lines that load goenv are added to your shell RC file.

- `goVersions` are installed with `goenv install`. The `latest` keyword tracks the newest release, and each apply installs it when a newer one is out (older installs are kept). `lts` isn't supported.
- `global` is set with `goenv global` and accepts `latest` too.
- `packages` are installed with `go install` using the global Go version. Use the full module path with a version, as `go install` expects.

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

- Programs are installed into `GOBIN`, or `$GOPATH/bin` when `GOBIN` isn't set. Make sure that directory is on your PATH; the [path](https://codifycli.com/resources/path) resource can add it.
