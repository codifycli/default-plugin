# vcpkg

[vcpkg](https://vcpkg.io) is Microsoft's package manager for C and C++ libraries. C++ has no built-in way to download a library such as fmt, Boost or OpenSSL. vcpkg downloads its source, builds it for your machine and hands it to CMake, so `find_package(fmt)` just works.

This resource installs vcpkg, sets `VCPKG_ROOT` and can install libraries for every project on the machine. Part of the [C and C++ group](https://codifycli.com/resources/groups/cpp).

## How it works

Codify clones the [vcpkg repository](https://github.com/microsoft/vcpkg) into `directory` (`~/vcpkg` by default) and runs its bootstrap script with telemetry turned off. It then adds two lines to your shell startup file: `VCPKG_ROOT` pointing at the clone, and the clone on your PATH. On Linux it first installs `git`, `curl`, `zip`, `unzip` and `tar` if any of them are missing.

Libraries in `packages` are installed in classic mode, which shares them between every project:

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

Add features in brackets (`curl[ssl]`) and a [triplet](https://learn.microsoft.com/vcpkg/concepts/triplets) after a colon (`zlib:x64-linux-dynamic`). Without a triplet, vcpkg builds for your machine (`arm64-osx`, `x64-linux` and so on). Codify compares packages by name and triplet, so adding a feature to a library that is already installed doesn't rebuild it.

Most projects list their libraries in a `vcpkg.json` instead (manifest mode). For those, leave `packages` empty and add a [project-install](https://codifycli.com/resources/project-install) resource, which runs `vcpkg install` in the project.

## Destroying

`codify destroy vcpkg` asks which libraries to remove, or whether to remove vcpkg itself. Removing a library also removes the installed libraries that depend on it. Removing vcpkg deletes the clone and the shell startup lines. The binary cache in `~/.cache/vcpkg` stays.

## Notes

- vcpkg builds every library from source, so it needs a compiler and CMake: add [gcc](https://codifycli.com/resources/gcc) or [llvm](https://codifycli.com/resources/llvm), and [cmake](https://codifycli.com/resources/cmake). The first install of a big library such as Boost takes a while.
- To update vcpkg and the list of libraries it knows about, run `git pull` in `~/vcpkg`.
- On ARM Linux, vcpkg needs CMake, Ninja and `VCPKG_FORCE_SYSTEM_BINARIES=1` set before the bootstrap.
- [conan](https://codifycli.com/resources/conan) is the other popular C++ package manager. A project usually picks one.
