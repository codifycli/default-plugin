# gleam

[Gleam](https://gleam.run) is a statically typed language for the Erlang virtual machine, with a friendly compiler and its own build tool. Programs compile to Erlang (or JavaScript), so running them on the BEAM needs Erlang.

This resource makes sure a Gleam compiler that fits is installed, and adds an [erlang](https://codifycli.com/resources/erlang) when you have none.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `gleam --version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `gleam`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g gleam@<version>`), and mise itself first when you don't have it.

`gleam` requires [erlang](https://codifycli.com/resources/erlang): when your config has no `erlang`, Codify adds one, which does nothing if an Erlang is already installed.

```json
[
  { "type": "gleam", "version": "1.5" }
]
```

`version` takes a release (`1.5`, or a partial one) or a keyword. `current`, the default, accepts any Gleam and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest release on endoflife.date, and a newer one installed anywhere counts. Ranges like `>=1.5` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall gleam` lists the Gleam versions in mise, and you pick the ones to remove. A Gleam installed another way, and mise itself, stay.

## Notes

- `gleam` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- Gleam ships as a single prebuilt binary.
- To compile to JavaScript only, you don't need Erlang, but Codify still adds it: running `gleam run` on the default target needs it.
