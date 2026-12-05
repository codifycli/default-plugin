# github-cli-alias

Creates a [GitHub CLI](../README.md) alias, a short name for a longer `gh` command.

## How it works

Codify runs `gh alias set <alias> <expansion>`. Arguments you pass to the alias are appended to the expansion, or fill `$1`, `$2` and so on:

```json
[
  { "type": "github-cli-alias", "alias": "co", "expansion": "pr checkout" },
  { "type": "github-cli-alias", "alias": "mine", "expansion": "pr list --author @me" },
  {
    "type": "github-cli-alias",
    "alias": "open-prs",
    "expansion": "gh pr list --json url --jq '.[].url' | xargs open",
    "shell": true
  }
]
```

With `shell`, the expansion runs through `sh`, so it can use pipes and redirects. A shell expansion must call `gh` itself.

Changing the expansion updates the alias. Destroying the resource deletes it with `gh alias delete`.

## Notes

- Aliases from templates run commands, so Codify asks you to approve them before the plan runs.
