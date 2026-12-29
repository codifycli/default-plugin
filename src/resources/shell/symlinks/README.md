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

## Windows

Windows supports symbolic links too, but only lets you create them with Developer Mode on (Settings > System > For developers) or from a terminal run as administrator. Without either, the apply stops and says so. Windows also needs to know whether a link points to a file or a folder, which Codify reads from the target. A link to a target that doesn't exist yet is made as a file link, so create folder targets first (a [git-repository](https://codifycli.com/resources/git-repository) clone, for example) and list them in `dependsOn`. `~` is your profile folder. With WSL, add `"target": "windows"` for a link on Windows.

## Notes

- If a regular file or directory already exists at a `path`, Codify won't overwrite it. Move it out of the way and apply again.
- Use [symlink](https://codifycli.com/resources/symlink) to declare each link as its own resource.
