# python

[Python](https://www.python.org) is a general purpose programming language. It is used for scripting, web backends, data work and machine learning. Most Linux distributions ship a Python 3 for the system's own tools. Developers often add their own with a version manager such as uv, pyenv or mise, to pick the version a project needs.

This resource makes sure a Python that fits the version you ask for is installed. It installs nothing itself. Before planning, Codify looks at your machine and uses the Python you already have, or the tool you already use, so you don't end up with a second copy of the same Python.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `python3 --version` in a new shell. When that version fits, nothing is installed, whatever put it there (your distribution, Homebrew, python.org).
2. Your config declares [uv](https://codifycli.com/resources/uv), [pyenv](https://codifycli.com/resources/pyenv) or a [mise-tool](https://codifycli.com/resources/mise-tool) for python. The version is added to it.
3. uv or pyenv already has a version that fits (mise too, for a release like `3.13` or `latest`). Nothing is installed.
4. uv or pyenv is installed. The version is installed with it.
5. None of them is. uv is installed, with the version.

uv is the default because it downloads prebuilt Pythons in seconds. pyenv builds Python from source, which takes minutes and needs compilers, so it is only picked when you use it already or when uv can't take the version: a range like `>=3.12` or `latest`. Codify doesn't change the `python` that uv puts on your PATH. uv adds `python3.13` next to the others, and a declared uv with `global` decides which one `python` is.

```json
[
  { "type": "python", "version": "3.13" },
  { "type": "venv", "envDir": "~/projects/my-app/.venv", "dependsOn": ["python"] }
]
```

`version` takes a release (`3.13`, `3.12.8`), a range (`>=3.12`) or a keyword. `current`, the default, accepts any Python 3 and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest one on endoflife.date, and installs it when neither your PATH nor a version manager has it. Python has no LTS releases, so `lts` isn't accepted.

`codify refresh` writes the Python you run now, the one `python3` starts. A version it still fits stays as you wrote it, and one it doesn't is replaced (`"3.12"` becomes `"3.13"`). `codify init` doesn't add a `python` block, since it already imports uv and pyenv.

## Destroying

`codify uninstall python` lists the Python versions in uv, pyenv and mise, and you pick the ones to remove. If your codify file asks for a version, the versions it matches are picked already. The system's Python and uv, pyenv or mise themselves are never removed.

## Notes

- `python` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- On macOS, `/usr/bin/python3` only counts once the Xcode Command Line Tools are installed: without them it's a stub that opens an install dialog.
- To pick the tool yourself, declare it in your config next to `python`, or use [uv](https://codifycli.com/resources/uv) or [pyenv](https://codifycli.com/resources/pyenv) directly.
