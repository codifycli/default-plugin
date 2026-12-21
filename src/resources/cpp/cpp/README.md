# cpp

C and C++ code needs to be compiled before it can run. Compilers like Clang and GCC are used for this. On macOS, Apple's Clang is included with the Xcode Command Line Tools. On Linux, GCC is the most common, often installed with `build-essential` on Debian or Ubuntu, or the distribution's `gcc` packages on others.

This resource makes sure a C and C++ compiler is installed, whichever one you have. Use it in front of cmake, vcpkg or a project that builds native code, so people who already have a compiler don't get a second one. Part of the [C and C++ group](https://codifycli.com/resources/groups/cpp).

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `c++ --version` in a new shell (`g++` with `"compiler": "gcc"`, `clang++` with `"compiler": "clang"`). When a compiler answers, nothing is installed.
2. Your config declares [xcode-tools](https://codifycli.com/resources/xcode-tools), [gcc](https://codifycli.com/resources/gcc) or [llvm](https://codifycli.com/resources/llvm) for that compiler. Nothing else is added.
3. One of them is already installed, even if it isn't on your PATH (Homebrew's GCC is `g++-15`, not `g++`). Nothing is installed.
4. Otherwise the usual one is installed: the Xcode Command Line Tools on macOS, GCC on Linux. With `"compiler": "clang"` on Linux that's LLVM, and with `"compiler": "gcc"` on macOS it's Homebrew's GCC.

No version request is needed. Any working compiler will do. If your project requires a specific GCC or LLVM release, use [gcc](https://codifycli.com/resources/gcc) or [llvm](https://codifycli.com/resources/llvm) with their `versions`.

```json
[
  { "type": "cpp" },
  { "type": "cmake", "ninja": true, "dependsOn": ["cpp"] }
]
```

On macOS, `g++` is Apple's Clang under another name, so it doesn't count when you ask for GCC.

## Destroying

`cpp` never removes a compiler: other software on your machine usually needs it. To remove one, uninstall [gcc](https://codifycli.com/resources/gcc), [llvm](https://codifycli.com/resources/llvm) or [xcode-tools](https://codifycli.com/resources/xcode-tools).

## Notes

- `cpp` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- `codify refresh` keeps a `cpp` block while a compiler is installed.
