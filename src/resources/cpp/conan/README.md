# conan

[Conan](https://conan.io) is a package manager for C and C++ libraries. Projects list the libraries they need in a `conanfile.txt` or `conanfile.py`, and Conan downloads prebuilt binaries from [ConanCenter](https://conan.io/center) (or builds them when there are none) and generates the files CMake needs to find them. Companies often run their own Conan server for internal libraries.

This resource installs Conan 2, creates a default build profile and adds the remotes you list. Part of the [C and C++ group](https://codifycli.com/resources/groups/cpp).

## How it works

On macOS, Codify installs Conan with Homebrew. On Linux it installs it with `uv tool install conan` when [uv](https://codifycli.com/resources/uv) is installed, and with `pipx install conan` otherwise (installing pipx first if needed). Both keep Conan in its own Python environment. If `~/.local/bin` isn't on your PATH yet, Codify adds it to your shell startup file.

After installing, Codify runs `conan profile detect --exist-ok`, which writes `~/.conan2/profiles/default` from the compiler it finds. A profile you already have is kept.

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

Remotes are matched by name, so changing a URL updates the remote. Remotes you didn't list, including ConanCenter, are left alone. To log in to a private remote, run `conan remote login company` once, or add an [action](https://codifycli.com/resources/action) that does it.

To install a cloned project's libraries, add a [project-install](https://codifycli.com/resources/project-install) resource. It runs `conan install . --build=missing` in the project.

## Destroying

Removing Conan uninstalls it with the tool that installed it (Homebrew, uv or pipx). If you installed Conan another way, such as `pip install conan`, Codify can't tell how to remove it and stops with an error. `~/.conan2`, with your profiles, remotes and the package cache, stays.

## Notes

- Conan needs a compiler to detect a profile and to build packages that have no prebuilt binary. Add a [gcc](https://codifycli.com/resources/gcc) or [llvm](https://codifycli.com/resources/llvm) resource.
- This resource installs Conan 2. Projects still on Conan 1 need `pip install "conan<2"`.
- [vcpkg](https://codifycli.com/resources/vcpkg) is the other popular C++ package manager. A project usually picks one.
