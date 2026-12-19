# cmake

[CMake](https://cmake.org) describes how to build a C or C++ project. A project's `CMakeLists.txt` lists its source files, libraries and options, and CMake turns that into build files for a build tool such as Make or Ninja. Most C and C++ projects on GitHub, and most C++ IDEs, use it.

This resource installs CMake and, if you ask for it, [Ninja](https://ninja-build.org), a small build tool that builds faster than Make. Part of the [C and C++ group](https://codifycli.com/resources/groups/cpp).

## How it works

Codify installs the `cmake` package with Homebrew on macOS and with apt, dnf or yum on Linux. With `ninja` set, it also installs `ninja` (Homebrew) or `ninja-build` (Linux):

```json
[
  { "type": "gcc" },
  { "type": "cmake", "ninja": true }
]
```

Then build a project with:

```sh
cmake -S . -B build -G Ninja
cmake --build build
```

Turning `ninja` off later uninstalls Ninja and keeps CMake.

## Notes

- Linux distributions ship the CMake that was current when they were released (3.22 on Ubuntu 22.04, 3.28 on 24.04). If a project needs a newer one, install it with a [uv](https://codifycli.com/resources/uv) resource (`"tools": ["cmake"]`) instead, which gets the latest release from PyPI.
- Codify checks the `cmake` and Ninja packages, not the commands on PATH. A CMake from pip or the cmake.org installer doesn't count, and Codify installs the package next to it. Turning `ninja` off only removes the Ninja package.
- CMake needs a compiler to build anything. Add a [gcc](https://codifycli.com/resources/gcc) or [llvm](https://codifycli.com/resources/llvm) resource.
