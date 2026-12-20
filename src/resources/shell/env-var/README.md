# env-var

Environment variables are settings that programs read from your shell, like `EDITOR` or `JAVA_HOME`. To keep one in every new terminal, it has to be exported in your shell startup file (`~/.zshrc` for zsh, `~/.bashrc` for bash).

This resource writes that `export` line for one variable. To set several at once, use [env-vars](https://codifycli.com/resources/env-vars).

## How it works

Codify appends a line like this:

```sh
export PNPM_HOME="$HOME/Library/pnpm"
```

Add one `env-var` per variable:

```json
[
  { "type": "env-var", "variable": "EDITOR", "value": "nvim" },
  { "type": "env-var", "variable": "BUN_INSTALL", "value": "$HOME/.bun" }
]
```

`value` may reference other variables (`$NAME` or `${NAME}`). Command substitution, backticks, quotes, backslashes and new lines aren't allowed on macOS and Linux, so a value can't run code when the shell starts.

Changing `value` rewrites the existing line. Destroying the resource removes it (on Windows, it deletes the variable).

## Windows

Windows has no shell startup file for this: Codify sets a user environment variable instead, a value under `HKCU\Environment` (System Properties, Environment Variables, the list for your account). Every program started afterwards gets it, including PowerShell, cmd and apps opened from the Start menu, and no administrator rights are needed. Codify tells Windows the variable changed, so new terminals pick it up; ones that are already open keep the old value.

References are rewritten the way Windows writes them: `$NAME` and `${NAME}` become `%NAME%`, `$HOME` becomes `%USERPROFILE%`, and a value with a reference is stored as an expandable string. Backslashes are allowed on Windows (`C:\tools\bin`); new lines aren't. `Path` can't be set this way: use [path](https://codifycli.com/resources/path).

With WSL, a resource without a target that also runs on Linux goes to WSL. Add `"target": "windows"` for a Windows variable.

## Notes

- Values are treated as sensitive and hidden in the plan. Even so, the value ends up in plain text in your startup file. Don't use this for secrets you wouldn't otherwise keep there.
- To manage several variables in one block, use [env-vars](https://codifycli.com/resources/env-vars). For project-level variables, use [env-file](https://codifycli.com/resources/env-file).
- To add directories to `PATH`, use [path](https://codifycli.com/resources/path).
