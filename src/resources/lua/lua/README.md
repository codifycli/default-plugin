# lua

[Lua](https://www.lua.org) is a small scripting language designed to be embedded in other programs. It is used by Neovim, the LÖVE game framework, Roblox and Redis scripts, and its interpreter is a single small binary.

This resource makes sure a Lua that fits the version you ask for is installed: the one Homebrew, apt or Neovim's setup already gave you, or else one from mise.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `lua -v` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `lua`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g lua@<version>`), and mise itself first when you don't have it.

```json
[
  { "type": "lua", "version": "5.4" }
]
```

`version` takes a release (`5.4`, or a partial one) or a keyword. `current`, the default, accepts any Lua and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest release on endoflife.date, and a newer one installed anywhere counts. Ranges like `>=5.4` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall lua` lists the Lua versions in mise, and you pick the ones to remove. A Lua installed another way, and mise itself, stay.

## Notes

- `lua` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- mise builds Lua from source, which is quick but needs a C compiler. On macOS that means the Xcode Command Line Tools; add [cpp](https://codifycli.com/resources/cpp) if your machine may not have one.
- `lua -v` is what counts, so LuaJIT (which installs `luajit`) doesn't satisfy it.
