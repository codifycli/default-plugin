# symlink

A symbolic link (symlink) is a file that points to another file or folder, like a shortcut. Programs that open the link get the file it points to. Symlinks are a common way to keep dotfiles in one git repository and link them into your home directory.

This resource creates one link at `path` that points to `source`, the same as `ln -s source path`. To create several, use [symlinks](https://codifycli.com/resources/symlinks).

## How it works

The most common use is linking files from a dotfiles repository into your home directory:

```json
[
  {
    "type": "git-repository",
    "repository": "git@github.com:me/dotfiles.git",
    "directory": "~/dotfiles"
  },
  { "type": "symlink", "path": "~/.vimrc", "source": "~/dotfiles/vimrc" }
]
```

The source doesn't have to exist when the link is created. Changing `source` points the existing link somewhere else. Destroying the resource deletes the link and leaves the source alone.

## Windows

Windows supports symbolic links too, but only lets you create them with Developer Mode on (Settings > System > For developers) or from a terminal run as administrator. Without either, the apply stops and says so. Windows also needs to know whether a link points to a file or a folder, which Codify reads from the source. A link to a source that doesn't exist yet is made as a file link, so create folder sources first (a [git-repository](https://codifycli.com/resources/git-repository) clone, for example) and list them in `dependsOn`. `~` is your profile folder. With WSL, add `"target": "windows"` for a link on Windows.

## Notes

- `source` was called `target` before Codify supported Windows, where `target` now says whether a resource goes to Windows or WSL. The CLI still reads a symlink's old `target` as `source` and warns you to rename it.

- If a regular file or directory already exists at `path`, Codify won't overwrite it. Move it out of the way (or into your dotfiles) and apply again.
- To manage many links in one block, use [symlinks](https://codifycli.com/resources/symlinks).
