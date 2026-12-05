# env-var

Sets a shell environment variable by writing an `export` line to your shell startup file (`~/.zshrc` for zsh, `~/.bashrc` for bash).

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

`value` may reference other variables (`$NAME` or `${NAME}`). Command substitution, backticks, quotes, backslashes and new lines aren't allowed, so a value can't run code when the shell starts.

Changing `value` rewrites the existing line. Destroying the resource removes it.

## Notes

- Values are treated as sensitive and hidden in the plan. Even so, the value ends up in plain text in your startup file. Don't use this for secrets you wouldn't otherwise keep there.
- To manage several variables in one block, use [env-vars](../env-vars/README.md). For project-level variables, use [env-file](../../file/env-file/README.md).
- To add directories to `PATH`, use [path](../path/README.md).
