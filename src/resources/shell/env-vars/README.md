# env-vars

Sets several shell environment variables in one block. Each one becomes an `export` line in your shell startup file (`~/.zshrc` for zsh, `~/.bashrc` for bash).

## How it works

```json
[
  {
    "type": "env-vars",
    "vars": [
      { "variable": "EDITOR", "value": "nvim" },
      { "variable": "PNPM_HOME", "value": "$HOME/Library/pnpm" }
    ]
  }
]
```

Values follow the same rules as [env-var](../env-var/README.md): they may reference other variables, but not run commands or contain quotes or backslashes. Changing a value rewrites its line, and removing a variable from the list deletes its line on the next apply.

With `declarationsOnly` (the default), Codify only looks at variables exported in your startup files, so `codify import env-vars` doesn't pull in everything that happens to be in your environment.

## Notes

- Values are hidden in the plan but end up in plain text in your startup file.
