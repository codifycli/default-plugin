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

## Notes

- Actions from templates run arbitrary commands, so Codify asks you to approve them before the plan runs.
- On macOS, a command that needs `git`, `make` or a compiler should `dependsOn` an `xcode-tools` resource. Actions don't add it on their own.
- When a dedicated resource exists for what you're doing, prefer it: it can show a real diff in the plan and can be destroyed.
