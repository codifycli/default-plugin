# xcode-tools

The Xcode Command Line Tools are Apple's compilers and developer tools for the terminal: `git`, `clang`, `make`, `python3` and others, without the full Xcode app. Many tools need them, including Homebrew, and a new Mac doesn't have them.

This resource installs them. macOS only. Codify adds it to the plan when another resource needs it.

## How it works

On a fresh Mac, `git`, `make` and the compilers are stubs that open an install dialog the first time they run. Codify installs the tools ahead of time through `softwareupdate`, so nothing stops partway through an apply.

You rarely need to declare this resource. Resources that need the tools, such as `homebrew`, `git`, `rbenv` or `git-repository`, require it, and Codify adds `xcode-tools` to the plan when it's missing. Declare it yourself when an [action](https://codifycli.com/resources/action) needs a compiler:

```json
[
  { "type": "xcode-tools", "os": ["macOS"] },
  {
    "type": "action",
    "action": "make install",
    "cwd": "~/projects/tool",
    "dependsOn": ["xcode-tools"]
  }
]
```

## Notes

- Installing takes several minutes and needs administrator rights.
- The full Xcode app (for iOS and macOS development) is a separate download. Use [xcodes](https://codifycli.com/resources/xcodes) for it.
