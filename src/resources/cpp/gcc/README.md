# gcc

[GCC](https://gcc.gnu.org), the GNU Compiler Collection, turns C and C++ source code into programs. `gcc` compiles C and `g++` compiles C++. It's the default compiler on most Linux distributions, and nearly every C or C++ project can be built with it.

This resource installs GCC and can add older or newer GCC versions next to it, for projects that need a specific one. Part of the [C and C++ group](https://codifycli.com/resources/groups/cpp).

## How it works

Codify installs GCC with your system's package manager:

| | Default GCC | `versions: ["13"]` |
|---|---|---|
| Ubuntu, Debian | `build-essential` (gcc, g++, make, C library headers) | `gcc-13`, `g++-13` |
| Fedora, RHEL | `gcc`, `gcc-c++`, `make` | `gcc-toolset-13-gcc`, `gcc-toolset-13-gcc-c++` |
| macOS | Homebrew `gcc` | Homebrew `gcc@13` |

Each extra version gives you its own commands, such as `gcc-13` and `g++-13`. Point a build at one with `CC=gcc-13 CXX=g++-13`, or set them for good with an [env-var](https://codifycli.com/resources/env-var) resource.

```json
[
  {
    "type": "gcc",
    "versions": ["12", "14"]
  },
  { "type": "env-var", "variable": "CXX", "value": "g++-14" }
]
```

Listing the version that is already the default (13 on Ubuntu 24.04, for example) changes nothing. On Linux, Codify counts GCC as installed whenever `gcc`, `g++` and `make` are on PATH, however they got there.

## Destroying

`codify destroy gcc` asks which extra versions to remove, or whether to remove GCC itself. Removing GCC uninstalls the packages from the table. On Ubuntu that's `build-essential` plus the compilers it pulled in that nothing else needs.

## Notes

- On macOS, `gcc` and `g++` are Apple's Clang under another name. Homebrew's GCC is `gcc-15`, `g++-15` and so on, with the version in the name. Most Mac projects build with Clang; install GCC on a Mac only when a project needs it.
- Older or newer versions than your Ubuntu release ships come from the [ubuntu-toolchain-r PPA](https://launchpad.net/~ubuntu-toolchain-r/+archive/ubuntu/test). Add it first, or the install fails with "Unable to locate package".
- Fedora ships one GCC. The `gcc-toolset` packages exist on RHEL, Rocky Linux and AlmaLinux, and install under `/opt/rh/gcc-toolset-13`. Run `scl enable gcc-toolset-13 bash` to use them.
- For Clang, add an [llvm](https://codifycli.com/resources/llvm) resource. Having both installed is common.
