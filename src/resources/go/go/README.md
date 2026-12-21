# go

[Go](https://go.dev) is the language used by Docker, Kubernetes, Terraform, and many other command line tools. Its toolchain compiles a project into a single program. Developers install it from go.dev, using a package manager, or with a version manager like goenv or mise when working on multiple projects that require different versions.

This resource makes sure a Go that fits the version you ask for is installed. It installs nothing itself. Before planning, Codify uses the Go you already have when it fits, else the version manager you already use, else goenv.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `go version` in a new shell. When that version fits, nothing is installed, whatever put it there (go.dev's installer, Homebrew, your distribution).
2. Your config declares [goenv](https://codifycli.com/resources/goenv) or a [mise-tool](https://codifycli.com/resources/mise-tool) for go. The version is added to it. Its default stays the one you set.
3. goenv already has a version that fits (mise too, for a release like `1.23` or `latest`). Nothing is installed.
4. goenv is installed. The version is installed with it.
5. It isn't. goenv is installed, with the version.

Declare goenv yourself to also install Go programs like gopls:

```json
[
  { "type": "goenv", "packages": ["golang.org/x/tools/gopls@latest"] },
  { "type": "go", "version": "latest" }
]
```

`version` takes a release (`1.23`, `1.23.4`), a range (`>=1.22`) or a keyword. `current`, the default, accepts any Go and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest one on go.dev, and installs it when neither your PATH nor a version manager has it. Go has no LTS releases, so `lts` isn't accepted.

`codify refresh` writes the Go you run now. A version it still fits stays as you wrote it, and one it doesn't is replaced. `codify init` doesn't add a `go` block, since it already imports goenv.

## Destroying

`codify uninstall go` lists the Go versions in goenv and mise, and you pick the ones to remove. If your codify file asks for a version, the versions it matches are picked already. A Go installed another way, and goenv or mise themselves, are never removed.

## Notes

- `go` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- To pick the version manager yourself, declare it in your config next to `go`, or use [goenv](https://codifycli.com/resources/goenv) directly.
