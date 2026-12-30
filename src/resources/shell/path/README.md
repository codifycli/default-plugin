# path

`PATH` is the list of directories your shell searches when you type a command. A tool installed outside the usual locations only works from the terminal once its directory is on `PATH`.

This resource adds directories to `PATH` for good by writing an export line to your shell startup file (`~/.zshrc` for zsh, `~/.bashrc` for bash).

## How it works

Set `path` for one directory or `paths` for several (not both). Codify appends an export line for each directory that isn't already on your PATH:

```sh
export PATH="$PATH:/Users/me/projects/tools/bin";
```

With `prepend`, the directory goes in front of the existing PATH instead, so its commands win over ones with the same name elsewhere:

```json
[
  { "type": "path", "path": "~/.local/bin", "prepend": true },
  { "type": "path", "paths": ["~/go/bin", "$HOME/.cargo/bin"] }
]
```

`~` is expanded to your home directory before the line is written, because shells don't expand it inside PATH. Variables such as `$HOME` are kept as written. Removing a directory from `paths` deletes its line on the next apply.

By default, a directory counts as present when it's in the current `PATH`, however it got there. Set `declarationsOnly` to only count directories added by a line in your startup files.

## Windows

On Windows the directories go into your user `Path`, the list under `HKCU\Environment` that System Properties shows as the Path for your account. Codify doesn't touch the system Path, so no administrator rights are needed, and it tells Windows the list changed so new terminals pick it up. `~` is expanded to your profile folder, backslashes are allowed (`C:\tools\bin`), and entries are compared without case or a trailing backslash. An entry stored as `%USERPROFILE%\bin` counts as `C:\Users\you\bin`. With `declarationsOnly`, only the user Path counts; without it, the whole Path of a new process does.

With WSL, a resource without a target that also runs on Linux goes to WSL. Add `"target": "windows"` for the Windows Path.

## Notes

- Changes show up in new terminals. Run `exec $SHELL` to reload the current one. On Windows, open a new terminal.
- If Codify can't find the line that adds a directory when it needs to remove it, the apply stops and asks you to remove it yourself.
