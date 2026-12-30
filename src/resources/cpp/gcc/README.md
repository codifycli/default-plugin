# gcc

[GCC](https://gcc.gnu.org), the GNU Compiler Collection, is a compiler that converts C and C++ source code into programs. `gcc` is the compiler for C and `g++` is the compiler for C++. It is the default compiler on most Linux distributions and can be used to build nearly every C or C++ project.

This resource installs GCC and can optionally install newer or older GCC versions alongside it for projects that need a specific version of GCC. It's part of the [C and C++ group](https://codifycli.com/resources/groups/cpp).

## How it works

Codify installs GCC using your system's package manager:

| | Default GCC | `versions: ["13"]` |
|---|---|---|
| Ubuntu, Debian | `build-essential` (gcc, g++, make, C library headers) | `gcc-13`, `g++-13` |
| Fedora, RHEL | `gcc`, `gcc-c++`, `make` | `gcc-toolset-13-gcc`, `gcc-toolset-13-gcc-c++` |
| macOS | Homebrew `gcc` | Homebrew `gcc@13` |

You get commands like `gcc-13` and `g++-13` for each version you install. You can use them with a build by setting `CC=gcc-13 CXX=g++-13`, or you can set them permanently using an [env-var](https://codifycli.com/resources/env-var) resource.

```json
[
  {
    "type": "gcc",
    "versions": ["12", "14"]
  },
  { "type": "env-var", "variable": "CXX", "value": "g++-14" }
]
```

Listing the default version (13 on Ubuntu 24.04 for example) has no effect. On Linux, Codify considers GCC installed if `gcc`, `g++` and `make` are on PATH, no matter how they got there.

## Destroying

Run `codify destroy gcc` to select extra versions to remove, or remove GCC itself. If you remove GCC, the packages in the table are uninstalled. On Ubuntu, this is `build-essential` and the compilers it pulled in that nothing else needs.

## Notes

- On macOS, `gcc` and `g++` are Apple's Clang under another name. Homebrew's GCC is `gcc-15`, `g++-15` and so on, with the version in the name. Most Mac projects build with Clang. Install GCC on a Mac only when a project needs it.
- Older or newer versions than your Ubuntu release ships come from the [ubuntu-toolchain-r PPA](https://launchpad.net/~ubuntu-toolchain-r/+archive/ubuntu/test). Add it first, or the install fails with "Unable to locate package".
- Fedora ships one GCC. The `gcc-toolset` packages exist on RHEL, Rocky Linux and AlmaLinux, and install under `/opt/rh/gcc-toolset-13`. Run `scl enable gcc-toolset-13 bash` to use them.
- Arch packages the current GCC as `gcc` and keeps older releases as `gcc14`, `gcc13` and so on only some of the time. When it has none, as after GCC 16 arrived, `versions` can only list the current release, and any other version fails before installing with a message that says so. `pacman -Ss '^gcc[0-9]+$'` shows what is there.
- For Clang, add an [llvm](https://codifycli.com/resources/llvm) resource. Having both installed is common.
