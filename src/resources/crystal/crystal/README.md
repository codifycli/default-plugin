# crystal

[Crystal](https://crystal-lang.org) has a syntax close to Ruby's but compiles to fast native programs and checks types at compile time. Libraries are called shards.

This resource makes sure a Crystal compiler that fits is installed.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `crystal --version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `crystal`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g crystal@<version>`), and mise itself first when you don't have it.

```json
[
  { "type": "crystal", "version": "1.14" }
]
```

`version` takes a release (`1.14`, or a partial one) or a keyword. `current`, the default, accepts any Crystal and installs the newest release when there is none. `latest` follows new releases: mise decides what the newest release is. Ranges like `>=1.14` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall crystal` lists the Crystal versions in mise, and you pick the ones to remove. A Crystal installed another way, and mise itself, stay.

## Notes

- `crystal` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- Crystal compiles through LLVM and links with your system's C toolchain, so programs need a C compiler to build: add [cpp](https://codifycli.com/resources/cpp) next to it.
