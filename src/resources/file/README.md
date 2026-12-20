# file

This resource creates a file with the contents you give it and keeps it that way: if the file changes on disk, the next apply writes it again. Use it for small config files, dotfiles and project templates that you want every machine to have.

## How it works

Codify writes `contents` to `path`, creating parent directories as needed. On later applies it compares the file with `contents` and rewrites it when they differ:

```json
[
  {
    "type": "file",
    "path": "~/.config/starship.toml",
    "contents": "add_newline = false\n\n[character]\nsuccess_symbol = \"[➜](bold green)\"\n"
  }
]
```

Set `onlyCreate` when the file is a starting point that you or a tool will edit afterwards. Codify then writes it once if it's missing and ignores later changes to its contents:

```json
[
  {
    "type": "file",
    "path": "~/projects/my-app/.env",
    "contents": "DATABASE_URL=\nAPI_KEY=\n",
    "onlyCreate": true
  }
]
```

Destroying the resource deletes the file.

## Notes

- On Windows, `~` is your profile folder (`C:\Users\you`) and paths can use either slash. The file is written exactly as `contents` says, so new lines stay `\n` (LF): most Windows editors and tools read that fine. With WSL, add `"target": "windows"` for a file on Windows; without a target it's written in your WSL home folder.
- `contents` is a JSON string, so new lines are written as `\n`. For long files, keep the file in a dotfiles repository and link it with [symlink](https://codifycli.com/resources/symlink) instead.
- For `.env` files, [env-file](https://codifycli.com/resources/env-file) is easier to read and marks the values as sensitive. For files that shouldn't live in your config at all, use [remote-file](https://codifycli.com/resources/remote-file).
