# rbenv

[rbenv](https://github.com/rbenv/rbenv) is a version manager for Ruby. It installs several Ruby versions side by side, with its [ruby-build](https://github.com/rbenv/ruby-build) plugin, and switches between them per project or for your user.

This resource installs rbenv and ruby-build, installs the Ruby versions you list, sets the global one and installs gems into it.

## How it works

On macOS, rbenv and ruby-build are installed with Homebrew. On Linux, Codify clones both from GitHub into `~/.rbenv` and installs Ruby's build dependencies with your package manager. Either way, `rbenv init` is added to your shell RC file.

- `rubyVersions` are installed with `rbenv install`. The `latest` keyword tracks the newest stable release, and each apply installs it when a newer one is out (older installs are kept). `lts` isn't supported.
- `global` is set with `rbenv global` and accepts `latest` too.
- `gems` are installed with `gem install` into the global Ruby. Pin a version with `name@version`.

```json
[
  {
    "type": "rbenv",
    "rubyVersions": ["latest", "3.2.4"],
    "global": "latest",
    "gems": ["bundler", "cocoapods", "rails@7.2.0"]
  }
]
```

Removing a version or a gem from its list uninstalls it on the next apply. Ruby versions and gems that were never in your config stay.

## Destroying

`codify destroy rbenv` asks which Ruby versions and gems to uninstall, or whether to remove rbenv itself. Removing rbenv deletes `~/.rbenv` (every Ruby version goes with it), uninstalls the Homebrew packages on macOS and removes the `rbenv init` line from your shell RC file.

## Notes

- Building a Ruby version takes several minutes. Run `codify apply --verbose` to follow the build output.
- Gems belong to the global Ruby. After you change `global`, the gems are installed again into the new version on the next apply.
