# symlink

A symbolic link (symlink) is a file that points to another file or folder, like a shortcut. Programs that open the link get the target. Symlinks are a common way to keep dotfiles in one git repository and link them into your home directory.

This resource creates one link at `path` that points to `target`, the same as `ln -s target path`. To create several, use [symlinks](https://codifycli.com/resources/symlinks).

## How it works

The most common use is linking files from a dotfiles repository into your home directory:

```json
[
  {
    "type": "git-repository",
    "repository": "git@github.com:me/dotfiles.git",
    "directory": "~/dotfiles"
  },
  { "type": "symlink", "path": "~/.vimrc", "target": "~/dotfiles/vimrc" }
]
```

The target doesn't have to exist when the link is created. Changing `target` points the existing link somewhere else. Destroying the resource deletes the link and leaves the target alone.

## Notes

- If a regular file or directory already exists at `path`, Codify won't overwrite it. Move it out of the way (or into your dotfiles) and apply again.
- To manage many links in one block, use [symlinks](https://codifycli.com/resources/symlinks).
