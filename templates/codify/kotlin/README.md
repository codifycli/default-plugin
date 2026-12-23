Kotlin is a programming language from JetBrains that runs on the Java Virtual Machine (the JVM). It's the main language for Android apps and is used more and more for servers, with frameworks like Spring Boot and Ktor. Kotlin code can use any Java library, so a Kotlin setup needs Java too, plus a build tool (usually Gradle) that downloads libraries and compiles the project.

Those three come from different places and each has its own versions, which is where most of the setup time goes. This template installs all of them with SDKMAN, a version manager for Java and the JVM, so updating or switching versions later is one `sdk` command. It asks which build tool you want, and can also set up Git, a code editor, an AI coding agent and a few Gradle aliases.

### What it does

1. **Sets up Git and GitHub** if you asked for it, with the [@codify/github](https://codifycli.com/templates/codify/github) template: your name and email on commits, the GitHub CLI signed in and an SSH key on your account.

2. **Installs SDKMAN.** Its installer puts everything in `~/.sdkman` (`~` is your home folder), and Codify adds the two lines that load it to `~/.zshrc` or `~/.bashrc`:
   ```bash
   curl -s "https://get.sdkman.io?rcupdate=false" | bash
   ```
   ```bash
   export SDKMAN_DIR="$HOME/.sdkman"
   [[ -s "$SDKMAN_DIR/bin/sdkman-init.sh" ]] && source "$SDKMAN_DIR/bin/sdkman-init.sh"
   ```
   The installer is a script piped from the internet. You can read it at https://get.sdkman.io first.

3. **Installs Java, Kotlin and your build tool** in the versions SDKMAN recommends. For Java that's the newest Eclipse Temurin LTS, and `JAVA_HOME` points at it in new terminals. With the default answer:
   ```bash
   sdk install java
   sdk install kotlin
   sdk install gradle
   ```
   Pick Maven to get `maven` instead of `gradle`, both to get both, or None when your projects come with a `gradlew` or `mvnw` wrapper that downloads its own.

4. **Installs a code editor** if you picked one. VS Code and Cursor get the Kotlin language extension (`fwcd.kotlin`) and the Gradle extension (`vscjava.vscode-gradle`). IntelliJ IDEA, made by the same company as Kotlin, needs no extras.

5. **Installs Claude Code or Codex** if you picked one.

6. **Adds Gradle aliases** if you asked for them: `gw` for `./gradlew`, `gwb` to build, `gwr` to run and `gwt` to test.

When it's done, open a new terminal and create a first project:
```bash
mkdir hello && cd hello
gradle init --type kotlin-application --dsl kotlin
./gradlew run
```

### Uninstalling

`codify uninstall @codify/kotlin` removes SDKMAN, which deletes `~/.sdkman` with Java, Kotlin, the build tools and anything else you installed with `sdk`, and takes its lines out of your shell startup files. The editor, the AI agent and the aliases go too if the template added them. Your projects and the libraries Gradle and Maven downloaded (`~/.gradle`, `~/.m2`) stay.
