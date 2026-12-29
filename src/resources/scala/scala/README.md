# scala

[Scala](https://www.scala-lang.org) combines functional and object oriented programming on the JVM. Spark, Akka and Play are written in it. Since Scala 3.5 the `scala` command is the Scala CLI, which compiles, runs and tests code without a separate build tool.

This resource makes sure a Scala that fits is installed, and adds a [java](https://codifycli.com/resources/java) when there is no Java on the machine.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `scala -version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `scala`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g scala@<version>`), and mise itself first when you don't have it.

`scala` requires [java](https://codifycli.com/resources/java): when your config has no `java`, Codify adds one, which does nothing if a Java is already installed.

```json
[
  { "type": "scala", "version": "3.5" }
]
```

`version` takes a release (`3.5`, or a partial one) or a keyword. `current`, the default, accepts any Scala and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest release on endoflife.date, and a newer one installed anywhere counts. Ranges like `>=3.5` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall scala` lists the Scala versions in mise, and you pick the ones to remove. A Scala installed another way, and mise itself, stay.

## Notes

- `scala` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- Scala 2 and Scala 3 print their version differently; both are read.
