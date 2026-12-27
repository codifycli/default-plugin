Java is one of the most used languages for backends, the servers behind websites and apps. Spring Boot is the most popular Java framework for backends. It comes with a web server, database access and configuration out of the box, so you can make a small API in a few files.

Java projects require a JDK (the Java Development Kit, which compiles and runs Java) and a build tool, usually Maven or Gradle, which downloads the libraries used by a project and builds it. Projects use different Java versions, so this template installs two and uses jenv to switch between them.

This template installs Java 21 and 25, Maven, Gradle and the Spring Boot command line tool. It adds shortcuts for creating and running Spring Boot apps. It asks two questions: which code editor you want set up for Java, if any, and whether you want to run local databases.

### What it does

1. **Install the build tools.** On a Mac they come from Homebrew, including the Spring Boot CLI from Spring's own Homebrew tap. On Debian and Ubuntu they come from apt, along with the Java 21 and 25 JDKs and the `curl`, `zip` and `unzip` programs that SDKMAN needs in step 4. apt's Gradle is years out of date, so on Linux Gradle comes from SDKMAN too. Both also install `git` and `jq`, a tool for reading JSON in the terminal.
   ```bash
   brew install git maven gradle jq spring-io/tap/spring-boot                                     # Mac
   sudo apt-get install -y git maven jq openjdk-21-jdk openjdk-25-jdk curl zip unzip              # Linux
   ```

2. **Set up jenv with Java 21 and 25**, and make 25 the default. jenv doesn't download Java itself. On a Mac, Codify installs the `openjdk@21` and `openjdk@25` Homebrew formulae first, then registers each JDK with jenv. jenv's `export` plugin keeps `JAVA_HOME` pointing at the selected version. These lines go in `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens:
   ```bash
   export PATH="$HOME/.jenv/bin:$PATH"
   eval "$(jenv init -)"
   ```
   ```bash
   brew install jenv openjdk@21 openjdk@25      # Mac. On Linux jenv is cloned into ~/.jenv
   jenv add /usr/lib/jvm/java-21-openjdk-amd64  # once per JDK
   jenv enable-plugin export
   jenv global 25
   ```
   A project can use 21 instead with `jenv local 21` in its folder.

3. **Pick up a code editor** if you chose one. VS Code gets Microsoft's Java extension pack, the Spring Boot tools and Lombok support, and format on save is turned on in its settings (`"editor.formatOnSave": true`). The Java extension finds both JDKs on its own.
   ```bash
   code --install-extension vscjava.vscode-java-pack
   code --install-extension vmware.vscode-boot-dev-pack
   code --install-extension vscjava.vscode-lombok
   ```
   Cursor gets the same setting and extensions, except Lombok, which its extension store doesn't have. IntelliJ IDEA is installed as it comes.

4. **Add the Spring Boot CLI and Gradle on Linux** through SDKMAN, a tool that installs Java SDKs and tools. Its installer is a script downloaded from the internet and run as is, so read it first if that worries you. The installer is skipped when SDKMAN is already in `~/.sdkman`, and each tool when its command (`spring`, `gradle`) already exists.
   ```bash
   curl -s https://get.sdkman.io | bash
   source "$HOME/.sdkman/bin/sdkman-init.sh"
   sdk install springboot
   sdk install gradle
   ```

5. **Start local databases** if you said yes. The [Local databases in Docker](https://codifycli.com/templates/codify/dev-databases) template installs Docker, asks which databases you want (PostgreSQL, MySQL, Redis, MongoDB or Mailpit) and a password, and runs each one in its own container that only this computer can reach. Apps made with `sb-new` expect PostgreSQL.

6. **Add Spring Boot aliases** to your shell startup file. `sb-new` creates a Maven app called `myapp` in the current folder, with a web server, JPA and PostgreSQL, Lombok, validation, DevTools and Actuator. `sb-new-gradle` does the same with Gradle. The rest run the Maven wrapper inside a project:
   ```bash
   alias sb-new='spring init --build=maven --java-version=21 --groupId=com.example --artifactId=myapp --dependencies=web,data-jpa,postgresql,lombok,validation,devtools,actuator --packaging=jar myapp'
   alias sb-run='./mvnw spring-boot:run'        # also sbr
   alias sb-build='./mvnw clean package -DskipTests'  # also sbb
   alias sb-test='./mvnw clean test'            # also sbt
   ```

### Uninstalling

`codify uninstall @codify/java-backend` uninstalls jenv and deletes `~/.jenv` but leaves the JDKs installed. It uninstalls your chosen editor (on Linux, it removes VS Code's extensions and settings) and deletes the aliases. On a Mac, it asks you which Homebrew formulae to remove, if any, or whether to remove Homebrew itself, which removes every Homebrew package on the machine. On Linux, it asks you which apt packages to remove, if any. It leaves SDKMAN and the Spring Boot CLI and Gradle it installed in `~/.sdkman`. If you ran local databases, it uninstalls Docker and removes the data for all containers, so back up first.
