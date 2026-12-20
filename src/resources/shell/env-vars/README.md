# env-vars

Environment variables are settings that programs read from your shell, like `EDITOR` or `JAVA_HOME`. To keep them in every new terminal, they have to be exported in your shell startup file (`~/.zshrc` for zsh, `~/.bashrc` for bash).

This resource sets several variables in one block. For a single variable, use [env-var](https://codifycli.com/resources/env-var).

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

Values follow the same rules as [env-var](https://codifycli.com/resources/env-var): they may reference other variables, but not run commands or contain quotes or backslashes. Changing a value rewrites its line, and removing a variable from the list deletes its line on the next apply.

On Windows each variable is a user environment variable, set the same way as [env-var](https://codifycli.com/resources/env-var) does it there: `$HOME` becomes `%USERPROFILE%`, backslashes are allowed, and new terminals see the change. Removing a variable from the list deletes it. Add `"target": "windows"` when you also use WSL.

With `declarationsOnly` (the default), Codify only looks at variables exported in your startup files, so `codify import env-vars` doesn't pull in everything that happens to be in your environment.

## Notes

- Values are hidden in the plan but end up in plain text in your startup file.
