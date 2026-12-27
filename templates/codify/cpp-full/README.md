Operating systems, game engines, databases and most software where speed matters are written in C or C++. These languages have to be installed in separate pieces: a compiler, a build tool, and usually a package manager, because C++ doesn't have a built-in package manager.

C and C++ projects usually describe their build in a `CMakeLists.txt` file, which CMake reads to produce the build. CMake hands the actual compiling to Ninja, a small, fast build tool. For libraries like fmt or Boost, the two popular package managers are Conan and vcpkg (from Microsoft).

This template installs a compiler, CMake and Ninja. It asks about the Clang tools, the package manager, and a few extras: Git and GitHub, a code editor, an AI coding agent and shell aliases.

### What it does

1. **Install GCC on Linux.** It is the compiler most Linux projects expect. On Debian and Ubuntu that's the `build-essential` package (`gcc`, `g++`, `make` and the C library headers), on Fedora `gcc`, `gcc-c++` and `make`. A Mac uses Apple's Clang compiler instead.
   ```bash
   sudo apt-get install -y build-essential
   ```

2. **Install Clang and its tools**, unless you said no. `clang-format` formats your code, `clang-tidy` finds bugs and style problems, and `clangd` gives your editor autocomplete and go to definition. On Linux these come from apt and add the Clang compiler next to GCC. On a Mac they come from Homebrew's `llvm`, added to the end of your PATH in `~/.zshrc` or `~/.bashrc` (the file your terminal runs when it opens), so `clang` stays Apple's.
   ```bash
   sudo apt-get install -y clang clang-format clang-tidy clangd lld lldb   # Linux
   brew install llvm                                                       # Mac
   ```
   ```bash
   export PATH="$PATH:/opt/homebrew/opt/llvm/bin"
   ```

3. **Install CMake and Ninja** with Homebrew on a Mac (`cmake`, `ninja`) or your Linux package manager (`cmake`, `ninja-build`).
   ```bash
   sudo apt-get install -y cmake ninja-build
   ```

4. **Install vcpkg or Conan**, whichever you picked (vcpkg by default).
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

5. **Set up Git and GitHub** if you said yes, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email, adds an SSH key to your GitHub account and can download one of your projects. A project with a `vcpkg.json` gets `vcpkg install`, one with a `conanfile.txt` or `conanfile.py` gets `conan install . --build=missing`.

6. **Install your code editor**, if you picked one. VS Code and Cursor get the clangd and CMake Tools extensions, set to build with Ninja, write the `compile_commands.json` file clangd reads, and format C and C++ files on save. CLion, JetBrains' C and C++ editor, is installed with its defaults. It's paid for commercial use after the trial.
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

7. **Install Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you. The official installers put the command in `~/.local/bin`.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

8. **Add shell aliases** if you said yes. `cmc` configures the project in the current folder into `./build`, with the libraries of the package manager you picked. With Conan it first runs `conan install` into `./build` and points CMake at the toolchain file Conan writes there. Projects whose conanfile uses `cmake_layout`, like the ones `conan new` makes, put that file elsewhere, so build those with `conan build .`. `cmb` builds it and `ctt` runs its tests.
   ```bash
   alias cmc='cmake -S . -B build -G Ninja -DCMAKE_EXPORT_COMPILE_COMMANDS=ON -DCMAKE_TOOLCHAIN_FILE=$VCPKG_ROOT/scripts/buildsystems/vcpkg.cmake'   # vcpkg
   alias cmc='conan install . --output-folder=build --build=missing && cmake -S . -B build -G Ninja -DCMAKE_EXPORT_COMPILE_COMMANDS=ON -DCMAKE_BUILD_TYPE=Release -DCMAKE_TOOLCHAIN_FILE=$PWD/build/conan_toolchain.cmake'   # Conan
   alias cmb='cmake --build build'
   alias ctt='ctest --test-dir build --output-on-failure'
   alias ll='ls -lah'
   ```

### Uninstalling

`codify uninstall @codify/cpp-full` removes CMake, Ninja and the Clang tools, and on Linux GCC (`build-essential` and the compilers it pulled in). It deletes vcpkg's folder and shell lines, but keeps its download cache in `~/.cache/vcpkg`. It uninstalls Conan and keeps `~/.conan2`, with your profiles and downloaded packages. It removes the editor, AI agent, aliases and the Git and GitHub setup, if you said yes to those. It never deletes a downloaded project.
