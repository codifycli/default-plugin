# file

Creates a file with the contents you give it and keeps it that way. Useful for small config files and project templates.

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

- `contents` is a JSON string, so new lines are written as `\n`. For long files, keep the file in a dotfiles repository and link it with [symlink](../shell/symlink/README.md) instead.
- For `.env` files, [env-file](env-file/README.md) is easier to read and marks the values as sensitive. For files that shouldn't live in your config at all, use [remote-file](remote-file/README.md).
