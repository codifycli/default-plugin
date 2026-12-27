Kotlin is a programming language developed by JetBrains, targeting the Java Virtual Machine (the JVM). It is the main language for Android apps and is increasingly used for servers, for example with Spring Boot and Ktor. Any Java library can be used from Kotlin, so a Kotlin setup also requires Java, plus a build tool (usually Gradle) to download libraries and compile the project.

Most of the setup time goes into installing the three above, which have different versions depending on where you get them from. This template installs all three using SDKMAN, a version manager for Java and the JVM, so you can update or switch versions with one `sdk` command later. It asks which build tool you want, and can also set up Git, a code editor, an AI coding agent and a few Gradle aliases.

### What it does

1. **Set up Git and GitHub** if you asked for it, with the [@codify/github](https://codifycli.com/templates/codify/github) template: your name and email on commits, the GitHub CLI signed in and an SSH key on your account.

2. **Install SDKMAN.** Its installer puts everything in `~/.sdkman` (`~` is your home folder), and Codify adds the two lines that load it to `~/.zshrc` or `~/.bashrc`:
   ```bash
   curl -s "https://get.sdkman.io?rcupdate=false" | bash
   ```
   ```bash
   export SDKMAN_DIR="$HOME/.sdkman"
   [[ -s "$SDKMAN_DIR/bin/sdkman-init.sh" ]] && source "$SDKMAN_DIR/bin/sdkman-init.sh"
   ```
   The installer is a script piped from the internet. You can read it at https://get.sdkman.io first.

3. **Get Java, Kotlin and your build tool** in the versions SDKMAN recommends. For Java that's the newest Eclipse Temurin LTS, and `JAVA_HOME` points at it in new terminals. With the default answer:
   ```bash
   sdk install java
   sdk install kotlin
   sdk install gradle
   ```
   Pick Maven to get `maven` instead of `gradle`, both to get both, or None when your projects come with a `gradlew` or `mvnw` wrapper that downloads its own.

4. **Add a code editor** if you picked one. VS Code and Cursor get the Kotlin language extension (`fwcd.kotlin`) and the Gradle extension (`vscjava.vscode-gradle`). IntelliJ IDEA, made by the same company as Kotlin, needs no extras.

5. **Claude Code or Codex** is installed if you picked one.

6. **Gradle aliases** are added if you asked for them: `gw` for `./gradlew`, `gwb` to build, `gwr` to run and `gwt` to test.

When it's done, open a new terminal and create a first project:
```bash
mkdir hello && cd hello
gradle init --type kotlin-application --dsl kotlin
./gradlew run
```

### Uninstalling

`codify uninstall @codify/kotlin` removes SDKMAN. This deletes `~/.sdkman` with Java, Kotlin, the build tools and anything else you installed with `sdk` and removes its lines from your shell startup files. If the template added the editor, the AI agent and the aliases, they go too. Your projects and the libraries Gradle and Maven downloaded (`~/.gradle`, `~/.m2`) stay.
