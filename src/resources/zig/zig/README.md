# zig

[Zig](https://ziglang.org) is a systems language and toolchain. Besides compiling Zig code, `zig cc` is a drop in C and C++ cross compiler, which is why projects like Bun and TigerBeetle build with it. Zig hasn't reached 1.0, and code written for one release often doesn't build on the next.

This resource makes sure the Zig release a project needs is installed. Pin a release (`0.13`) rather than `latest`: a new Zig release usually breaks builds.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `zig version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `zig`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g zig@<version>`), and mise itself first when you don't have it.

```json
[
  { "type": "zig", "version": "0.13" }
]
```

`version` takes a release (`0.13`, or a partial one) or a keyword. `current`, the default, accepts any Zig and installs the newest release when there is none. `latest` follows new releases: mise decides what the newest release is. Ranges like `>=0.13` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall zig` lists the Zig versions in mise, and you pick the ones to remove. A Zig installed another way, and mise itself, stay.

## Notes

- `zig` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- Zig ships as a prebuilt archive, so installing takes seconds.
- `latest` follows Zig's releases as mise lists them.
