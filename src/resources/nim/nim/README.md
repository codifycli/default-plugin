# nim

[Nim](https://nim-lang.org) is a compiled language with Python like syntax. It compiles through C, C++ or JavaScript, so its programs are small and fast. Nimble is its package manager.

This resource makes sure a Nim compiler that fits is installed.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `nim --version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `nim`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g nim@<version>`), and mise itself first when you don't have it.

```json
[
  { "type": "nim", "version": "2.2" }
]
```

`version` takes a release (`2.2`, or a partial one) or a keyword. `current`, the default, accepts any Nim and installs the newest release when there is none. `latest` follows new releases: mise decides what the newest release is. Ranges like `>=2.2` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall nim` lists the Nim versions in mise, and you pick the ones to remove. A Nim installed another way, and mise itself, stay.

## Notes

- `nim` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- Nim compiles through C, so building programs needs a C compiler: add [cpp](https://codifycli.com/resources/cpp) next to it.
