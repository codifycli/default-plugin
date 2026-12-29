# kotlin

[Kotlin](https://kotlinlang.org) is a JVM language from JetBrains and the main language for Android apps. The `kotlin` and `kotlinc` commands compile and run Kotlin outside of Gradle and IntelliJ, and they need a Java to run.

This resource makes sure the Kotlin command line compiler is installed, and adds a [java](https://codifycli.com/resources/java) when there is no Java on the machine. Android Studio and IntelliJ bring their own Kotlin, so you only need this to use Kotlin from a terminal.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `kotlin -version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `kotlin`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g kotlin@<version>`), and mise itself first when you don't have it.

`kotlin` requires [java](https://codifycli.com/resources/java): when your config has no `java`, Codify adds one, which does nothing if a Java is already installed.

```json
[
  { "type": "java", "version": "21" },
  { "type": "kotlin" }
]
```

`version` takes a release (`2.0`, or a partial one) or a keyword. `current`, the default, accepts any Kotlin and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest release on endoflife.date, and a newer one installed anywhere counts. Ranges like `>=2.0` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall kotlin` lists the Kotlin versions in mise, and you pick the ones to remove. A Kotlin installed another way, and mise itself, stay.

## Notes

- `kotlin` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- `kotlin -version` starts a JVM, so the check takes a second or two.
