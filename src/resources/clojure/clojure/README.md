# clojure

[Clojure](https://clojure.org) is a Lisp for the JVM, built around immutable data. The Clojure CLI (`clojure` and `clj`) starts a REPL and runs projects from their `deps.edn`. It downloads Clojure itself as a library, so its version is the CLI's version.

This resource makes sure the Clojure CLI is installed, and adds a [java](https://codifycli.com/resources/java) when there is no Java on the machine.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `clojure --version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `clojure`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g clojure@<version>`), and mise itself first when you don't have it.

`clojure` requires [java](https://codifycli.com/resources/java): when your config has no `java`, Codify adds one, which does nothing if a Java is already installed.

```json
[
  { "type": "clojure", "version": "1.12" }
]
```

`version` takes a release (`1.12`, or a partial one) or a keyword. `current`, the default, accepts any Clojure and installs the newest release when there is none. `latest` follows new releases: mise decides what the newest release is. Ranges like `>=1.12` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall clojure` lists the Clojure versions in mise, and you pick the ones to remove. A Clojure installed another way, and mise itself, stay.

## Notes

- `clojure` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- The version is the CLI's (`1.12.0.1479`). A prefix like `1.12` is happy with any CLI release of Clojure 1.12.
