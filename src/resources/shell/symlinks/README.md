# symlinks

A symbolic link (symlink) is a file that points to another file or folder, like a shortcut. Symlinks are a common way to keep dotfiles in one git repository and link them into your home directory.

This resource manages several links in one block. For a single link, use [symlink](https://codifycli.com/resources/symlink).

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
- Use [symlink](https://codifycli.com/resources/symlink) to declare each link as its own resource.
