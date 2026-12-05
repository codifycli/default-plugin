# alias

A shell alias is a short name for a longer command, like `gs` for `git status`. Aliases are defined in your shell startup file (`~/.zshrc` for zsh, `~/.bashrc` for bash), which runs every time you open a terminal.

This resource adds one alias to that file. To manage several at once, use [aliases](https://codifycli.com/resources/aliases).

## How it works

Codify appends a line like this to the startup file:

```sh
alias gco='git checkout'
```

Quotes in `value` are escaped, so the value is used exactly as written. Add one `alias` resource per alias:

```json
[
  { "type": "alias", "alias": "gco", "value": "git checkout" },
  { "type": "alias", "alias": "ll", "value": "ls -lah" }
]
```

Changing `value` rewrites the existing line. Destroying the resource removes it.

## Notes

- If the alias already exists with a different value but Codify can't find the line that defines it (for example, it comes from a framework such as oh-my-zsh), the apply stops and asks you to remove it yourself.
- To manage many aliases in one block, use [aliases](https://codifycli.com/resources/aliases).
- Aliases aren't imported automatically, since most shells define dozens of them. Use `codify import alias` and pick the ones you want.
