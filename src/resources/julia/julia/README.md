# julia

[Julia](https://julialang.org) is a language for scientific and numerical computing that compiles to fast native code while reading like Python or MATLAB. It is popular in research, data science and simulation.

This resource makes sure a Julia that fits is installed. mise downloads the official binaries, so it takes a minute, not a build.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `julia --version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `julia`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g julia@<version>`), and mise itself first when you don't have it.

```json
[
  { "type": "julia", "version": "1.11" }
]
```

`version` takes a release (`1.11`, or a partial one) or a keyword. `current`, the default, accepts any Julia and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest release on endoflife.date, and a newer one installed anywhere counts. Ranges like `>=1.11` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall julia` lists the Julia versions in mise, and you pick the ones to remove. A Julia installed another way, and mise itself, stay.

## Notes

- `julia` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- Julia also has its own version manager, juliaup. A Julia installed with it is on your PATH and counts like any other.
