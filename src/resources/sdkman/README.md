# sdkman

Java code runs on the JVM. A Java project usually needs more than Java: a JDK of the right version, a build tool like Maven or Gradle, sometimes Kotlin, Scala or the Spring Boot CLI. These have their own releases and downloads, and different projects want different versions. [SDKMAN](https://sdkman.io) is a version manager for all of them. `sdk install gradle` downloads Gradle to your home folder and `sdk use java 21.0.5-tem` switches the JDK in the current terminal.

This resource installs SDKMAN and the SDKs (candidates) you list.

## How it works

Codify runs SDKMAN's official installer (`curl -s "https://get.sdkman.io?rcupdate=false" | bash`) which installs everything in `~/.sdkman` or in `SDKMAN_DIR` if you set it. If you're on Linux and `zip`, `unzip` and `tar` aren't installed yet, Codify installs them first, because the installer won't start without them. Because SDKMAN requires Bash 4 or newer and macOS ships with Bash 3.2, Codify installs `bash` from Homebrew on a Mac and runs SDKMAN's commands with that Bash. It doesn't change your login shell or `/bin/bash`, and zsh loads SDKMAN just fine. Then Codify adds the two lines to load SDKMAN to your shell startup file (`.zshrc` or `.bashrc`):

```bash
export SDKMAN_DIR="$HOME/.sdkman"
[[ -s "$SDKMAN_DIR/bin/sdkman-init.sh" ]] && source "$SDKMAN_DIR/bin/sdkman-init.sh"
```

`sdk install` installs each entry in `candidates`. A string (`"java"`) installs the SDKMAN-recommended version (for Java, the newest Eclipse Temurin LTS), including any version you already have. An object pins an exact version, in the format `sdk list <name>` prints:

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

Codify answers SDKMAN's "make this the default?" question with yes. This means the last version installed is the default version for new terminals. Codify doesn't modify your `~/.sdkman/etc/config`. Codify looks in `~/.sdkman/candidates/<name>/<version>` to see what versions are installed.

Removing an entry from the list will cause the SDK to be uninstalled on the next apply. SDKs installed manually with `sdk install` are not affected.

## Destroying

`codify destroy sdkman` asks which SDKs to uninstall, or whether to remove SDKMAN. Removing SDKMAN deletes `~/.sdkman` with every JDK and tool in it, and takes its lines out of your shell startup files (also the ones SDKMAN's installer wrote, if you installed it by hand before).

## Notes

- Java versions are named by release and vendor: `21.0.5-tem` is Temurin, `-zulu` is Azul Zulu, `-graal` is GraalVM, `-amzn` is Amazon Corretto. SDKMAN drops old patch releases from its list, so a pinned Java version can stop installing on a new machine. A plain `"java"` doesn't have that problem.
- `JAVA_HOME` follows the default Java in new terminals, so Gradle, Maven and IntelliJ IDEA pick it up.
- [jenv](https://codifycli.com/resources/jenv) is the other way to switch Java versions: it uses JDKs you installed with Homebrew or apt instead of downloading its own.
