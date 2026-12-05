# symlinks

Manages several symbolic links in one block, for example to link everything in a dotfiles repository into your home directory.

## How it works

Each entry creates a link at `path` pointing to `target`, the same as `ln -s target path`:

```json
[
  {
    "type": "symlinks",
    "symlinks": [
      { "path": "~/.zshrc", "target": "~/dotfiles/zshrc" },
      { "path": "~/.gitconfig", "target": "~/dotfiles/gitconfig" },
      { "path": "~/.config/nvim", "target": "~/dotfiles/nvim" }
    ]
  }
]
```

Changing an entry's target repoints that link. Removing an entry deletes its link on the next apply and leaves the target alone.

## Notes

- If a regular file or directory already exists at a `path`, Codify won't overwrite it. Move it out of the way and apply again.
- Use [symlink](../symlink/README.md) to declare each link as its own resource.
