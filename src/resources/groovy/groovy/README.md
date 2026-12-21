# groovy

[Groovy](https://groovy-lang.org) is a dynamic JVM language best known as the language of Gradle build scripts and Jenkins pipelines. The `groovy` command runs scripts directly.

This resource makes sure a Groovy that fits is installed, and adds a [java](https://codifycli.com/resources/java) when there is no Java on the machine. Gradle projects don't need it: Gradle runs build scripts with its own Groovy.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `groovy --version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `groovy`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g groovy@<version>`), and mise itself first when you don't have it.

`groovy` requires [java](https://codifycli.com/resources/java): when your config has no `java`, Codify adds one, which does nothing if a Java is already installed.

```json
[
  { "type": "groovy", "version": "4.0" }
]
```

`version` takes a release (`4.0`, or a partial one) or a keyword. `current`, the default, accepts any Groovy and installs the newest release when there is none. `latest` follows new releases: mise decides what the newest release is. Ranges like `>=4.0` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall groovy` lists the Groovy versions in mise, and you pick the ones to remove. A Groovy installed another way, and mise itself, stay.

## Notes

- `groovy` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- The version is Groovy's (`4.0.23`); the Java it runs on is checked by [java](https://codifycli.com/resources/java).
