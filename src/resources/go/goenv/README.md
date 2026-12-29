# goenv

[goenv](https://github.com/go-nv/goenv) is a Go version manager. It allows you to install multiple versions of Go side by side, and to switch between them for your user or per project. This can be useful when working on projects that require different Go releases.

This resource installs goenv, installs the Go versions you list, sets the global one and installs Go programs with `go install`.

## How it works

On macOS, goenv is installed via Homebrew. On Linux, Codify clones the goenv repository to `~/.goenv`. In both cases, goenv is added to your shell RC file via a few lines.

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

Removing a package or version from its list uninstalls it on the next apply (packages are uninstalled by deleting their binary). Anything that was installed by hand with `go install` or goenv remains.

## Destroying

`codify destroy goenv` will prompt you to uninstall Go versions and packages, or remove goenv itself. If you choose to remove goenv, it will delete `~/.goenv` (which includes all Go versions) and remove the goenv lines from your shell RC file.

## Notes

- goenv 3 installs a few default tools (gopls, golangci-lint, staticcheck, delve) after each Go install. That comes from goenv's own `goenv tools` settings, and `packages` has no part in it. Turn it off there if you don't want it.
- Programs are installed into `GOBIN`, or `$GOPATH/bin` when `GOBIN` isn't set. Make sure that directory is on your PATH. The [path](https://codifycli.com/resources/path) resource can add it.
