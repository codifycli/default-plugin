# llvm

[LLVM](https://llvm.org) is a set of compiler tools. [Clang](https://clang.llvm.org) is its C and C++ compiler. It includes `clang` and `clang++`, `clang-format` (formats code), `clang-tidy` (finds bugs and style problems), `clangd` (the language server for editor autocomplete), and the `lldb` debugger. Apple's compiler on macOS is a version of Clang.

Installs Clang and those tools, and can add other LLVM versions alongside it. Part of the [C and C++ group](https://codifycli.com/resources/groups/cpp).

## How it works

Codify installs LLVM using your system's package manager:

| | Default LLVM | `versions: ["18"]` |
|---|---|---|
| Ubuntu, Debian | `clang`, `clang-format`, `clang-tidy`, `clangd`, `lld`, `lldb` | the same packages with `-18` at the end |
| Fedora | `clang`, `clang-tools-extra`, `lld`, `lldb` | `clang18`, `llvm18` |
| macOS | Homebrew `llvm` | Homebrew `llvm@18` |

On Linux, versioned tools are called `clang-18`, `clang-format-18`.

Homebrew's LLVM is not put on PATH by default on macOS to avoid conflicting with Apple's Clang. Codify adds Homebrew's LLVM to your shell startup file. By default, Homebrew's LLVM is added to the end of PATH, so `clang` is Apple's while `clangd`, `clang-tidy` and `clang-format` (which Apple does not ship) are Homebrew's. Set `overrideAppleClang` to put Homebrew's newer `clang` first:

```json
[
  {
    "type": "llvm",
    "overrideAppleClang": true
  }
]
```

On macOS, versioned installs (`llvm@18`) are not added to PATH. You can find them in `$(brew --prefix)/opt/llvm@18/bin`.

## Destroying

`codify destroy llvm` prompts you for which extra versions to remove, or whether to remove LLVM itself. If you remove LLVM, Codify uninstalls the packages from the table and removes the PATH line Codify added on macOS.

## Notes

- Codify checks the packages in the table, and does not check `clang` on PATH. A Clang you installed another way (a tarball from llvm.org, a CI image) doesn't count, and Codify installs the packages next to it.
- Ubuntu's own repositories have a few LLVM versions. For the newest ones, add the [apt.llvm.org](https://apt.llvm.org) repository first.
- Apple's Clang and Homebrew's Clang are different. Apple's builds against the macOS SDK out of the box, while Homebrew's is newer and supports more of the latest C++ standard. Keep `overrideAppleClang` off unless a project needs the newer one.
- For GCC, add a [gcc](https://codifycli.com/resources/gcc) resource.
