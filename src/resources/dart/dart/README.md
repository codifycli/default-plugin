# dart

[Dart](https://dart.dev) is the language behind Flutter, and also runs command line programs and servers on its own. The Dart SDK holds the `dart` command, which compiles, runs, formats and manages packages with pub.

This resource makes sure a Dart SDK that fits is installed. A Flutter install counts: its `dart` is on your PATH too.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `dart --version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `dart`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g dart@<version>`), and mise itself first when you don't have it.

```json
[
  { "type": "dart", "version": "3.5" }
]
```

`version` takes a release (`3.5`, or a partial one) or a keyword. `current`, the default, accepts any Dart and installs the newest release when there is none. `latest` follows new releases: mise decides what the newest release is. Ranges like `>=3.5` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall dart` lists the Dart versions in mise, and you pick the ones to remove. A Dart installed another way, and mise itself, stay.

## Notes

- `dart` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- `latest` follows the stable channel.
