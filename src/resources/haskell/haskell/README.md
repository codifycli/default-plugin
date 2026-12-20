# haskell

Haskell is a purely functional language with a strong type system. [GHC](https://www.haskell.org/ghc/), the Glasgow Haskell Compiler, is the compiler almost everyone uses. Cabal and Stack build projects on top of it.

This resource makes sure a GHC that fits is installed. It's called `haskell` because that's what people look for; the version is GHC's (`9.10`).

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `ghc --numeric-version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `ghc`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g ghc@<version>`), and mise itself first when you don't have it.

```json
[
  { "type": "haskell", "version": "9.10" }
]
```

`version` takes a release (`9.10`, or a partial one) or a keyword. `current`, the default, accepts any Haskell (GHC) and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest release on endoflife.date, and a newer one installed anywhere counts. Ranges like `>=9.10` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall haskell` lists the Haskell (GHC) versions in mise, and you pick the ones to remove. A Haskell (GHC) installed another way, and mise itself, stay.

## Notes

- `haskell` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- Cabal and Stack aren't installed. GHCup is the other common way to get GHC; a GHC it installed is on your PATH and counts.
