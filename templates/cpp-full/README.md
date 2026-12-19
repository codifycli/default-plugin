C and C++ are the languages behind operating systems, game engines, databases and most software where speed matters. Unlike most languages, they come in separate pieces you install yourself: a compiler that turns your code into a program, a build tool, and often a package manager for libraries, since C++ has none built in.

Most C and C++ projects describe how they're built in a `CMakeLists.txt` file, which CMake reads to produce the build. Ninja is a small, fast build tool that CMake hands the actual compiling to. For libraries like fmt or Boost, vcpkg (from Microsoft) and Conan are the two popular package managers.

This template installs a compiler, CMake and Ninja. It asks whether you want the Clang tools, which package manager to use, and about a few extras: Git and GitHub, a code editor, an AI coding agent and shell aliases.

### What it does

1. **Installs GCC on Linux**, the compiler most Linux projects expect. On Debian and Ubuntu that's the `build-essential` package (`gcc`, `g++`, `make` and the C library headers), on Fedora `gcc`, `gcc-c++` and `make`. A Mac uses Apple's Clang compiler instead.
   ```bash
   sudo apt-get install -y build-essential
   ```

2. **Installs Clang and its tools**, unless you said no: `clang-format` formats your code, `clang-tidy` finds bugs and style problems, and `clangd` gives your editor autocomplete and go to definition. On Linux these come from apt and add the Clang compiler next to GCC. On a Mac they come from Homebrew's `llvm`, added to the end of your PATH in `~/.zshrc` or `~/.bashrc` (the file your terminal runs when it opens), so `clang` stays Apple's.
   ```bash
   sudo apt-get install -y clang clang-format clang-tidy clangd lld lldb   # Linux
   brew install llvm                                                       # Mac
   ```
   ```bash
   export PATH="$PATH:/opt/homebrew/opt/llvm/bin"
   ```

3. **Installs CMake and Ninja** with Homebrew on a Mac (`cmake`, `ninja`) or your Linux package manager (`cmake`, `ninja-build`).
   ```bash
   sudo apt-get install -y cmake ninja-build
   ```

4. **Installs vcpkg or Conan**, whichever you picked (vcpkg by default).
   - vcpkg is cloned into `~/vcpkg` (`~` is your home folder) and built with its bootstrap script, with Microsoft's usage tracking turned off. Two lines in your shell startup file set `VCPKG_ROOT` and put `vcpkg` on your PATH. On Linux Codify first installs `git`, `curl`, `zip`, `unzip` and `tar` if they're missing.
     ```bash
     git clone https://github.com/microsoft/vcpkg.git ~/vcpkg
     ~/vcpkg/bootstrap-vcpkg.sh -disableMetrics
     ```
     ```bash
     export VCPKG_ROOT="/Users/ada/vcpkg"
     export PATH="$VCPKG_ROOT:$PATH"
     ```
   - Conan comes from Homebrew on a Mac. On Linux it's installed with `pipx` (or `uv` if you have it), which keeps it in its own Python environment. Codify then writes a default build profile to `~/.conan2/profiles/default` from the compiler it finds.
     ```bash
     pipx install conan
     conan profile detect --exist-ok
     ```

5. **Sets up Git and GitHub** if you said yes, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email, adds an SSH key to your GitHub account and can download one of your projects. A project with a `vcpkg.json` gets `vcpkg install`, one with a `conanfile.txt` or `conanfile.py` gets `conan install . --build=missing`.

6. **Installs your code editor**, if you picked one. VS Code and Cursor get the clangd and CMake Tools extensions, set to build with Ninja, write the `compile_commands.json` file clangd reads, and format C and C++ files on save. CLion, JetBrains' C and C++ editor, is installed with its defaults. It's paid for commercial use after the trial.
   ```bash
   code --install-extension llvm-vs-code-extensions.vscode-clangd
   code --install-extension ms-vscode.cmake-tools
   ```
   ```json
   "cmake.generator": "Ninja",
   "cmake.configureSettings": { "CMAKE_EXPORT_COMPILE_COMMANDS": "ON" },
   "[c]": { "editor.formatOnSave": true },
   "[cpp]": { "editor.formatOnSave": true }
   ```

7. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you. The official installers put the command in `~/.local/bin`.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

8. **Adds shell aliases** if you said yes. `cmc` configures the project in the current folder into `./build`, with the libraries of the package manager you picked. With Conan it first runs `conan install` into `./build` and points CMake at the toolchain file Conan writes there. Projects whose conanfile uses `cmake_layout`, like the ones `conan new` makes, put that file elsewhere, so build those with `conan build .`. `cmb` builds it and `ctt` runs its tests.
   ```bash
   alias cmc='cmake -S . -B build -G Ninja -DCMAKE_EXPORT_COMPILE_COMMANDS=ON -DCMAKE_TOOLCHAIN_FILE=$VCPKG_ROOT/scripts/buildsystems/vcpkg.cmake'   # vcpkg
   alias cmc='conan install . --output-folder=build --build=missing && cmake -S . -B build -G Ninja -DCMAKE_EXPORT_COMPILE_COMMANDS=ON -DCMAKE_BUILD_TYPE=Release -DCMAKE_TOOLCHAIN_FILE=$PWD/build/conan_toolchain.cmake'   # Conan
   alias cmb='cmake --build build'
   alias ctt='ctest --test-dir build --output-on-failure'
   alias ll='ls -lah'
   ```

### Uninstalling

`codify uninstall @codify/cpp-full` removes CMake, Ninja and the Clang tools, and on Linux GCC (`build-essential` and the compilers it pulled in). vcpkg's folder and shell lines are deleted, but its download cache in `~/.cache/vcpkg` stays. Conan is uninstalled and `~/.conan2`, with your profiles and downloaded packages, stays. It also removes what you said yes to: the editor, AI agent, aliases and the Git and GitHub setup. A downloaded project is never deleted.
