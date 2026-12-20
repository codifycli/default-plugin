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

## Windows

PowerShell aliases can only stand for a single command, without arguments. To keep what a shell alias does (`gs -s` runs `git status -s`), Codify writes each alias as a function that passes its arguments on, one line in your PowerShell profile:

```powershell
Remove-Item -LiteralPath 'Alias:gs' -Force -ErrorAction SilentlyContinue; function gs { git status @args }
```

PowerShell already has aliases for many short names (`gc`, `gp`, `gl`, `rm`, `ls`) and runs them before a function, so the line removes the built in alias first. The value is PowerShell code: `&&` and `||` don't work in Windows PowerShell 5.1, and Unix commands like `grep` only work if you installed them. Codify writes the line to the profile every PowerShell host loads (`profile.ps1` next to `$PROFILE`), and to PowerShell 7's too when it's installed. Values on several lines aren't allowed.

Windows doesn't let PowerShell run profile scripts until you allow it. If yours doesn't, Codify says so after the apply: run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once. With WSL, add `"target": "windows"` for a PowerShell alias; without a target it goes to your shell in WSL.

## Notes

- If the alias already exists with a different value but Codify can't find the line that defines it (for example, it comes from a framework such as oh-my-zsh), the apply stops and asks you to remove it yourself.
- To manage many aliases in one block, use [aliases](https://codifycli.com/resources/aliases).
- Aliases aren't imported automatically, since most shells define dozens of them. Use `codify import alias` and pick the ones you want.
