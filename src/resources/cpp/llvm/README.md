# llvm

[LLVM](https://llvm.org) is a set of compiler tools, and [Clang](https://clang.llvm.org) is its C and C++ compiler. Besides `clang` and `clang++`, it comes with `clang-format` (formats code), `clang-tidy` (finds bugs and style problems), `clangd` (the language server editors use for autocomplete) and the `lldb` debugger. Apple's compiler on macOS is a version of Clang.

This resource installs Clang and those tools, and can add other LLVM versions next to it. Part of the [C and C++ group](https://codifycli.com/resources/groups/cpp).

## How it works

Codify installs LLVM with your system's package manager:

| | Default LLVM | `versions: ["18"]` |
|---|---|---|
| Ubuntu, Debian | `clang`, `clang-format`, `clang-tidy`, `clangd`, `lld`, `lldb` | the same packages with `-18` at the end |
| Fedora | `clang`, `clang-tools-extra`, `lld`, `lldb` | `clang18`, `llvm18` |
| macOS | Homebrew `llvm` | Homebrew `llvm@18` |

On Linux the versioned tools have the version in their name: `clang-18`, `clang-format-18`.

On macOS, Homebrew doesn't put its LLVM on PATH, so that it doesn't clash with Apple's Clang. Codify adds it to your shell startup file. By default it goes at the end of PATH: `clang` stays Apple's, and `clang-format`, `clang-tidy` and `clangd`, which Apple doesn't ship, come from Homebrew. Set `overrideAppleClang` to put Homebrew's newer `clang` first:

```json
[
  {
    "type": "llvm",
    "overrideAppleClang": true
  }
]
```

Versioned installs on macOS (`llvm@18`) aren't added to PATH. They live in `$(brew --prefix)/opt/llvm@18/bin`.

## Destroying

`codify destroy llvm` asks which extra versions to remove, or whether to remove LLVM itself. Removing LLVM uninstalls the packages from the table and, on macOS, removes the PATH line Codify added.

## Notes

- Codify checks the packages in the table, not `clang` on PATH. A Clang you installed another way (a tarball from llvm.org, a CI image) doesn't count, and Codify installs the packages next to it.
- Ubuntu's own repositories have a few LLVM versions. For the newest ones, add the [apt.llvm.org](https://apt.llvm.org) repository first.
- Apple's Clang and Homebrew's Clang aren't the same: Apple's builds against the macOS SDK out of the box, while Homebrew's is newer and supports more of the latest C++ standard. Keep `overrideAppleClang` off unless a project needs the newer one.
- For GCC, add a [gcc](https://codifycli.com/resources/gcc) resource.
