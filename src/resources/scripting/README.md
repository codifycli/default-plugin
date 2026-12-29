# action

This resource runs a shell command as part of an apply. Use it for setup steps no other resource covers: running a project's bootstrap script, creating a directory, or calling a CLI to configure something. A `condition` command decides whether it needs to run, so it doesn't run again on every apply.

## How it works

`action` runs in an interactive login shell, so your PATH and shell configuration are loaded. `cwd` sets the directory it runs in.

Without a `condition`, the action shows up in every plan and runs on every apply. With one, Codify runs the condition during the plan:

- exit code 0 means the work is already done, and the action is left out of the plan;
- any other exit code means it should run.

Write the condition as a check of the end state you want:

```json
[
  {
    "type": "action",
    "condition": "test -d ~/projects/my-app/node_modules",
    "action": "npm install",
    "cwd": "~/projects/my-app"
  },
  {
    "type": "action",
    "condition": "command -v bun",
    "action": "curl -fsSL https://bun.sh/install | bash"
  }
]
```

Set `requiresRoot` for commands that need administrator rights; Codify asks for your password and runs the command with root privileges. Don't put `sudo` in the command. Set `requiresStdin` when the command asks the user for input.

Actions can't be undone, so destroying one does nothing.

## Windows

On Windows, `action` and `condition` run in Windows PowerShell 5.1 (`powershell.exe`, without your profile), so write them in PowerShell, not in a Unix shell. The environment is loaded from the registry first, so a tool installed earlier in the same apply is found. `requiresRoot` runs the command as administrator, and Windows asks you to allow it.

PowerShell cmdlets that answer a question don't set an exit code: `Test-Path` exits with 0 whether the path exists or not. Turn the answer into an exit code yourself:

```json
[
  {
    "type": "action",
    "condition": "if (-not (Test-Path ~/projects/my-app/node_modules)) { exit 1 }",
    "action": "npm install",
    "cwd": "~/projects/my-app"
  },
  {
    "type": "action",
    "condition": "Get-Command bun -ErrorAction Stop",
    "action": "irm bun.sh/install.ps1 | iex"
  }
]
```

A command that fails (`-ErrorAction Stop`, or a program that exits with a code other than 0) counts as a failure, so the second condition works as written. Windows PowerShell 5.1 has no `&&` or `||`: use `;` or `if ($?) { ... }`. With WSL, an action without a target runs in WSL, in your Linux shell. Add `"target": "windows"` to run it in PowerShell.

## Notes

- Actions from templates run arbitrary commands, so Codify asks you to approve them before the plan runs.
- On macOS, a command that needs `git`, `make` or a compiler should `dependsOn` an `xcode-tools` resource. Actions don't add it on their own.
- When a dedicated resource exists for what you're doing, prefer it: it can show a real diff in the plan and can be destroyed.
