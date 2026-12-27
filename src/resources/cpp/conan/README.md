# conan

[Conan](https://conan.io) is a package manager for C and C++ libraries. Projects declare their dependencies in a `conanfile.txt` or `conanfile.py`, and Conan downloads prebuilt binaries from [ConanCenter](https://conan.io/center) (or builds them if there are none) and generates the files that CMake needs to find them. Companies often have their own Conan server for internal libraries.

This resource installs Conan 2, creates a default build profile and adds the remotes you list. Part of the [C and C++ group](https://codifycli.com/resources/groups/cpp).

## How it works

Codify uses Homebrew to install Conan on macOS. On Linux, it uses `uv tool install conan` if [uv](https://codifycli.com/resources/uv) is installed, otherwise `pipx install conan` (installing pipx first if needed). Both install Conan in its own Python environment. Codify also adds `~/.local/bin` to your shell startup file if it's not on your PATH.

When installed, Codify runs `conan profile detect --exist-ok` and writes `~/.conan2/profiles/default` based on the detected compiler. This won't overwrite an existing profile.

`remotes` adds servers to download packages from:

```json
[
  { "type": "gcc" },
  { "type": "cmake", "ninja": true },
  {
    "type": "conan",
    "remotes": [
      { "name": "company", "url": "https://conan.example.com/artifactory/api/conan/conan-local" }
    ]
  }
]
```

A remote is matched by name, so a URL change updates the remote. Remotes not listed, including ConanCenter, are left alone. You can add an [action](https://codifycli.com/resources/action) to log in to a private remote, or run `conan remote login company` once.

Use a [project-install](https://codifycli.com/resources/project-install) resource to install the libraries of a cloned project. This runs `conan install . --build=missing` in the project.

## Destroying

Conan is uninstalled using the tool it was installed with (Homebrew, uv or pipx). If Conan was installed another way, for example with `pip install conan`, Codify does not know how to uninstall it and stops with an error. Your profiles, remotes and package cache in `~/.conan2` are preserved.

## Notes

- Conan needs a compiler to detect a profile and to build packages that have no prebuilt binary. Add a [gcc](https://codifycli.com/resources/gcc) or [llvm](https://codifycli.com/resources/llvm) resource.
- This resource installs Conan 2. Projects still on Conan 1 need `pip install "conan<2"`.
- [vcpkg](https://codifycli.com/resources/vcpkg) is the other popular C++ package manager. A project usually picks one.
