# erlang

[Erlang](https://www.erlang.org) and its OTP libraries run highly available systems: telecom switches, RabbitMQ, WhatsApp's servers. Elixir and Gleam compile to the same virtual machine, the BEAM, so they need an Erlang installed to run.

This resource makes sure an Erlang/OTP release that fits is installed. You rarely need to declare it: [elixir](https://codifycli.com/resources/elixir) and [gleam](https://codifycli.com/resources/gleam) add it when there is none. Declare it to pin the OTP release.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `erl (reading its OTP_VERSION)` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `erlang`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g erlang@<version>`), and mise itself first when you don't have it.

```json
[
  { "type": "erlang", "version": "27" }
]
```

`version` takes a release (`27`, or a partial one) or a keyword. `current`, the default, accepts any Erlang and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest release on endoflife.date, and a newer one installed anywhere counts. Ranges like `>=27` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall erlang` lists the Erlang versions in mise, and you pick the ones to remove. An Erlang installed another way, and mise itself, stay.

## Notes

- `erlang` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- mise builds Erlang from source with kerl. That takes 10 minutes or more and needs a C compiler, OpenSSL and ncurses headers. Homebrew (`brew install erlang`) or your distribution's `erlang` package is much faster, and `erlang` uses either when it's on your PATH.
- The version is the full OTP release (`27.1.2`). A major like `27` is happy with any 27.x.
