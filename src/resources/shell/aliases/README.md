# aliases

Manages several shell aliases in one block. Each alias is saved in your shell startup file (`~/.zshrc` for zsh, `~/.bashrc` for bash).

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

## Notes

- Use [alias](../alias/README.md) when you'd rather declare each alias as its own resource, for example to give one a `dependsOn` or an `os` filter.
