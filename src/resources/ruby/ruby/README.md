# ruby

[Ruby](https://www.ruby-lang.org) is the language behind Rails, CocoaPods and many command line tools. macOS still ships an old Ruby 2.6 for the system, so developers install their own with a version manager like rbenv or mise.

This resource ensures a Ruby matching your requested version is present. It doesn't install anything itself. During planning, Codify prefers the Ruby you have, then your version manager, then rbenv.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `ruby --version` in a new shell. When that version fits, nothing is installed, whatever put it there (Homebrew, your distribution, chruby).
2. Your config declares [rbenv](https://codifycli.com/resources/rbenv) or a [mise-tool](https://codifycli.com/resources/mise-tool) for ruby. The version is added to it. Its default stays the one you set.
3. rbenv already has a version that fits (mise too, for a release like `3.4` or `latest`). Nothing is installed.
4. rbenv is installed. The version is installed with it.
5. It isn't. rbenv is installed, with the version.

rbenv builds Ruby from source, so the first install takes a few minutes. Declare rbenv yourself to also install gems:

```json
[
  { "type": "rbenv", "gems": ["bundler", "rails"] },
  { "type": "ruby", "version": "latest" }
]
```

`version` takes a release (`3.4`, `3.3.6`), a range (`>=3.3`) or a keyword. `current`, the default, accepts any Ruby and installs the newest release when there is none. `latest` follows new releases: Codify looks up the newest one on endoflife.date, and installs it when neither your PATH nor a version manager has it. Ruby has no LTS releases, so `lts` isn't accepted. macOS's Ruby 2.6 counts like any other, so ask for a version (`">=3.3"`) when you need a recent one.

`codify refresh` writes the Ruby you run now. A version it still fits stays as you wrote it, and one it doesn't is replaced. `codify init` doesn't add a `ruby` block, since it already imports rbenv.

## Destroying

`codify uninstall ruby` lists the Ruby versions in rbenv and mise, and you pick the ones to remove. If your codify file asks for a version, the versions it matches are picked already. macOS's Ruby and rbenv or mise themselves are never removed.

## Notes

- `ruby` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- To pick the version manager yourself, declare it in your config next to `ruby`, or use [rbenv](https://codifycli.com/resources/rbenv) directly.
