# sdkman

Java code runs on the JVM, and a Java project usually needs more than Java itself: a JDK of the right version, a build tool like Gradle or Maven, sometimes Kotlin, Scala or the Spring Boot CLI. Each of these has its own downloads and releases, and different projects want different versions. [SDKMAN](https://sdkman.io) is a version manager for all of them. `sdk install gradle` downloads Gradle into your home folder, and `sdk use java 21.0.5-tem` switches the JDK in the current terminal.

This resource installs SDKMAN and the SDKs (SDKMAN calls them candidates) you list.

## How it works

Codify runs SDKMAN's official installer (`curl -s "https://get.sdkman.io?rcupdate=false" | bash`), which puts everything in `~/.sdkman`, or in `SDKMAN_DIR` when you set it. On Linux it first installs `zip`, `unzip` and `tar` when they're missing, because the installer won't start without them. SDKMAN needs Bash 4 or newer and macOS comes with Bash 3.2, so on a Mac Codify installs `bash` from Homebrew and runs SDKMAN's commands with it. Your login shell and `/bin/bash` aren't changed, and zsh loads SDKMAN fine. Codify then adds the two lines that load SDKMAN to your shell startup file (`.zshrc` or `.bashrc`):

```bash
export SDKMAN_DIR="$HOME/.sdkman"
[[ -s "$SDKMAN_DIR/bin/sdkman-init.sh" ]] && source "$SDKMAN_DIR/bin/sdkman-init.sh"
```

Each entry in `candidates` is installed with `sdk install`. A name on its own (`"java"`) installs the version SDKMAN recommends, which for Java is the newest Eclipse Temurin LTS, and any version you already have counts. An object pins an exact version, written the way `sdk list <name>` prints it:

```json
[
  {
    "type": "sdkman",
    "candidates": [
      "java",
      "gradle",
      { "name": "maven", "version": "3.9.9" },
      "kotlin"
    ]
  }
]
```

Codify answers SDKMAN's "make this the default?" question with yes, so the version installed last becomes the default in new terminals. Your `~/.sdkman/etc/config` isn't changed. Installed versions live in `~/.sdkman/candidates/<name>/<version>`, which is what Codify reads to see what's there.

Taking an entry out of the list uninstalls it on the next apply. SDKs you installed yourself with `sdk install` stay.

## Destroying

`codify destroy sdkman` asks which SDKs to uninstall, or whether to remove SDKMAN. Removing SDKMAN deletes `~/.sdkman` with every JDK and tool in it, and takes its lines out of your shell startup files (also the ones SDKMAN's installer wrote, if you installed it by hand before).

## Notes

- Java versions are named by release and vendor: `21.0.5-tem` is Temurin, `-zulu` is Azul Zulu, `-graal` is GraalVM, `-amzn` is Amazon Corretto. SDKMAN drops old patch releases from its list, so a pinned Java version can stop installing on a new machine. A plain `"java"` doesn't have that problem.
- `JAVA_HOME` follows the default Java in new terminals, so Gradle, Maven and IntelliJ IDEA pick it up.
- [jenv](https://codifycli.com/resources/jenv) is the other way to switch Java versions: it uses JDKs you installed with Homebrew or apt instead of downloading its own.
