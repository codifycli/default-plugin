# vcpkg

[vcpkg](https://vcpkg.io) is Microsoft's package manager for C and C++ libraries. C++ has no built-in way to download a library like fmt, Boost or OpenSSL. vcpkg downloads the source, builds it on your machine and gives it to CMake, so `find_package(fmt)` just works.

This resource installs vcpkg, sets `VCPKG_ROOT` and can install libraries for every project on the machine. Part of the [C and C++ group](https://codifycli.com/resources/groups/cpp).

## How it works

Codify clones the [vcpkg repository](https://github.com/microsoft/vcpkg) into `directory` (`~/vcpkg` by default) and runs its bootstrap script with telemetry disabled. It then appends two lines to your shell startup file, to add the clone to your PATH and set `VCPKG_ROOT` to point at it. If `git`, `curl`, `zip`, `unzip` or `tar` are missing on Linux, they are installed first.

Libraries in `packages` are installed in classic mode, shared between every project:

```json
[
  { "type": "gcc" },
  { "type": "cmake", "ninja": true },
  {
    "type": "vcpkg",
    "packages": ["fmt", "spdlog", "curl[ssl]"]
  }
]
```

Add features in brackets (`curl[ssl]`) and a [triplet](https://learn.microsoft.com/vcpkg/concepts/triplets) after a colon (`zlib:x64-linux-dynamic`). If no triplet is specified, vcpkg builds for your machine (`arm64-osx`, `x64-linux` and so on). Codify compares packages by name and triplet, so adding a feature to a library that is already installed doesn't rebuild it.

For projects that use a `vcpkg.json` (manifest mode) to list their libraries, leave `packages` empty and instead add a [project-install](https://codifycli.com/resources/project-install) resource to run `vcpkg install` in the project.

## Destroying

`codify destroy vcpkg` asks which libraries to remove, or whether to remove vcpkg itself. If you remove a library, the installed libraries that depend on it are also removed. If you remove vcpkg itself, it deletes the clone and the shell startup lines. The binary cache in `~/.cache/vcpkg` stays.

## Notes

- vcpkg builds every library from source, so it needs a compiler and CMake: add [gcc](https://codifycli.com/resources/gcc) or [llvm](https://codifycli.com/resources/llvm), and [cmake](https://codifycli.com/resources/cmake). The first install of a big library such as Boost takes a while.
- To update vcpkg and the list of libraries it knows about, run `git pull` in `~/vcpkg`.
- On ARM Linux, vcpkg needs CMake, Ninja and `VCPKG_FORCE_SYSTEM_BINARIES=1` set before the bootstrap.
- [conan](https://codifycli.com/resources/conan) is the other popular C++ package manager. A project usually picks one.
