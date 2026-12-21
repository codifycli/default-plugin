# elixir

[Elixir](https://elixir-lang.org) is a functional language that runs on Erlang's virtual machine. Phoenix, its web framework, is what most people install it for. Each Elixir release is compiled for a range of Erlang/OTP releases, so the two are usually pinned together.

This resource makes sure an Elixir that fits is installed, and adds an [erlang](https://codifycli.com/resources/erlang) when you have none, so Elixir has something to run on.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `elixir --version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `elixir`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g elixir@<version>`), and mise itself first when you don't have it.

`elixir` requires [erlang](https://codifycli.com/resources/erlang): when your config has no `erlang`, Codify adds one, which does nothing if an Erlang is already installed.

```json
[
  { "type": "erlang", "version": "27" },
  { "type": "elixir", "version": "1.17" }
]
```

`version` takes a release (`1.17`, or a partial one) or a keyword. `current`, the default, accepts any Elixir and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest release on endoflife.date, and a newer one installed anywhere counts. Ranges like `>=1.17` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall elixir` lists the Elixir versions in mise, and you pick the ones to remove. An Elixir installed another way, and mise itself, stay.

## Notes

- `elixir` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- Elixir installs in seconds; the Erlang it needs is what takes time when it's built from source (see [erlang](https://codifycli.com/resources/erlang)).
- `elixir --version` checks the Elixir on your PATH, and fails when Erlang is missing, so an Elixir without an Erlang counts as missing.
