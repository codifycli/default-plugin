# java

Java programs, from Android apps and Gradle builds to Spring services and Minecraft servers, run on a JDK (Java Development Kit). Several companies build the JDK from the same OpenJDK source: Eclipse Temurin, Amazon Corretto, Azul Zulu, Oracle's own and others. They behave the same for most work, and teams usually just need a given release, like 17 or 21.

This resource makes sure a JDK of the release you ask for is installed. It installs nothing itself. Before planning, Codify looks at what you have and uses it when it fits, so a Java you installed with Homebrew, SDKMAN or your distribution's packages counts.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `java -version` in a new shell. When the release fits, and the distribution too if you named one, nothing is installed.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for java, or [jenv](https://codifycli.com/resources/jenv) and you didn't ask for a distribution other than `openjdk` (jenv installs OpenJDK). The release is added to it.
3. mise already has that JDK. Nothing is installed.
4. Otherwise mise installs it, as `temurin-21` (or the distribution you named), and [mise](https://codifycli.com/resources/mise) is installed first if you don't have it.

```json
[
  { "type": "java", "version": "17", "distribution": "corretto" },
  { "type": "project-install", "directory": "~/projects/my-app", "dependsOn": ["java"] }
]
```

Leave `distribution` out to accept any build of the release that is already there. When Codify has to install one, it picks Eclipse Temurin.

On macOS, apps that look for Java on their own (Android Studio, IntelliJ, Gradle started outside a terminal) ask `/usr/libexec/java_home`, which only knows the JDKs in `/Library/Java/JavaVirtualMachines`. When mise installs a JDK, Codify links it there as `mise-temurin-21.jdk`, which asks for your password.

mise keeps one list of Java versions as your default. Installing Java 21 with mise makes it the default `java` in your shell, and a Java 17 that mise had as the default stays installed but is no longer the default.

`codify refresh` writes the Java you run now: with Java 21.0.5 on your PATH, `"17"` becomes `"21"`. A distribution you named is updated the same way.

## Destroying

`codify uninstall java` lists the JDKs installed with mise and jenv, and you pick the ones to remove (removing one from mise also removes its link in `/Library/Java/JavaVirtualMachines`). The JDKs your codify file matches are picked already. mise and jenv stay installed. A JDK installed another way, like Homebrew's `openjdk` formula or an Oracle installer, is shown above the list and left alone.

With `-y` Codify removes only the JDKs your config matches, and stops when it matches none.

## Notes

- `java` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- Resources that build Java projects, like [android-app](https://codifycli.com/resources/android-app) and [project-install](https://codifycli.com/resources/project-install), run after `java` when your config has both.
- To manage the JDKs yourself, use [mise-tool](https://codifycli.com/resources/mise-tool) with `"tool": "java"` or [jenv](https://codifycli.com/resources/jenv) directly.
