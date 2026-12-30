# aliases

A shell alias is a short name for a longer command, like `gs` for `git status`. Aliases are defined in your shell startup file (`~/.zshrc` for zsh, `~/.bashrc` for bash).

This resource manages several aliases in one block. For a single alias, use [alias](https://codifycli.com/resources/alias).

## How it works

Each entry becomes a line in the startup file, with quotes in the value escaped:

```json
[
  {
    "type": "aliases",
    "aliases": [
      { "alias": "gco", "value": "git checkout" },
      { "alias": "gst", "value": "git status" },
      { "alias": "ll", "value": "ls -lah" }
    ]
  }
]
```

Changing an alias's value rewrites its line. Removing an alias from the list deletes its line on the next apply.

With `declarationsOnly` (the default), Codify only looks at aliases written in your startup files. Aliases defined some other way, for example by oh-my-zsh plugins, are ignored, so `codify import aliases` doesn't pull in every alias your framework ships.

## Windows

PowerShell aliases can only stand for a single command, without arguments. To keep what a shell alias does (`gs -s` runs `git status -s`), Codify writes each alias as a function that passes its arguments on, one line in your PowerShell profile:

```powershell
Remove-Item -LiteralPath 'Alias:gs' -Force -ErrorAction SilentlyContinue; function gs { git status @args }
```

PowerShell already has aliases for many short names (`gc`, `gp`, `gl`, `rm`, `ls`) and runs them before a function, so the line removes the built in alias first. The value is PowerShell code: `&&` and `||` don't work in Windows PowerShell 5.1, and Unix commands like `grep` only work if you installed them. Codify writes the line to the profile every PowerShell host loads (`profile.ps1` next to `$PROFILE`), and to PowerShell 7's too when it's installed. Values on several lines aren't allowed.

Windows doesn't let PowerShell run profile scripts until you allow it. If yours doesn't, Codify says so after the apply: run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once. With WSL, add `"target": "windows"` for a PowerShell alias; without a target it goes to your shell in WSL.

## Notes

- Use [alias](https://codifycli.com/resources/alias) when you'd rather declare each alias as its own resource, for example to give one a `dependsOn` or an `os` filter.
