The Spring team maintains a sample app called Spring PetClinic to demonstrate how to build a Spring Boot application. It's a small website for a vet clinic where you can look up owners, add their pets and book visits. People use it to learn Spring Boot, to try out a new Java or Spring version, or to have a realistic app to test tools against. It runs with an in-memory database, so you don't need to install or start anything else.

This template installs Java, clones PetClinic, and downloads everything the build needs to run the app with a single command. It will ask where to put the code, and optionally install Git, a code editor, and an AI coding agent.

### What it does

1. **Sets up Git and GitHub** if you asked for it, with the [@codify/github](https://codifycli.com/templates/codify/github) template. It sets your name and email on commits, signs in the GitHub CLI and adds an SSH key to your account.

2. **Installs Java with SDKMAN.** [SDKMAN](https://sdkman.io) is a version manager for Java and the tools around it. Its installer puts everything in `~/.sdkman` (`~` is your home folder), and Codify adds the lines that load it to `~/.zshrc` or `~/.bashrc`. PetClinic needs Java 17 or newer, and the JDK SDKMAN recommends (the newest Eclipse Temurin LTS) is newer than that.
   ```bash
   curl -s "https://get.sdkman.io?rcupdate=false" | bash
   source ~/.sdkman/bin/sdkman-init.sh
   sdk install java
   ```
   The installer is a script piped from the internet, like most version managers use. You can read it at https://get.sdkman.io first.

3. **Clones PetClinic** into the folder you picked, `~/projects/spring-petclinic` by default. If the folder is already a clone of it, it's left alone.
   ```bash
   git clone https://github.com/spring-projects/spring-petclinic.git ~/projects/spring-petclinic
   ```

4. **Downloads the dependencies.** The project ships with the Maven wrapper (`mvnw`), a small script that fetches the right Maven version itself, so Maven doesn't have to be installed. It downloads Spring Boot and the other libraries into `~/.m2`:
   ```bash
   cd ~/projects/spring-petclinic
   ./mvnw -B dependency:go-offline
   ```
   The project can build with Gradle as well, but its README starts with Maven, so that's what is used here.

5. **Installs a code editor** if you picked one. VS Code and Cursor get Microsoft's Java extension pack and the Spring Boot tools (`vscjava.vscode-java-pack`, `vmware.vscode-boot-dev-pack`). IntelliJ IDEA opens the project as it is.

6. **Installs Claude Code or Codex** if you picked one. PetClinic is small enough that an agent can read all of it, which makes it a good place to try one.

When it's done, start the app and open http://localhost:8080:
```bash
cd ~/projects/spring-petclinic
./mvnw spring-boot:run
```

### Uninstalling

`codify uninstall @github-projects/spring-petclinic` removes SDKMAN. This deletes `~/.sdkman`, including every JDK and tool installed in it (also ones you added later with `sdk install`), and removes the SDKMAN lines from your shell startup files. If the template installed the AI agent or editor, they are removed. The cloned project and libraries in `~/.m2` are left in place. Remove them yourself when you're done.
