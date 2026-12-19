# github-cli-auth

The [GitHub CLI](https://cli.github.com) (`gh`) has to be signed in to a GitHub account before it can do anything with your repositories.

This resource signs `gh` in, in the browser or with a token. It needs [github-cli](https://codifycli.com/resources/github-cli). Part of the [GitHub CLI group](https://codifycli.com/resources/groups/github-cli).

## How it works

Without a `token`, Codify runs `gh auth login --web`. gh shows a one-time code and opens the browser, and the apply continues once you've approved the login. If `gitProtocol` is set on the `github-cli` resource, the login uses it instead of asking.

```json
[
  { "type": "github-cli", "gitProtocol": "ssh" },
  { "type": "github-cli-auth", "scopes": ["admin:public_key"] }
]
```

With a `token` (a classic or fine-grained personal access token), Codify logs in with `gh auth login --with-token`, which needs no browser. Keep the token out of the config with a `${{ secrets.user.NAME }}` reference to a value saved on the dashboard:

```json
[
  {
    "type": "github-cli-auth",
    "token": "${{ secrets.user.GITHUB_TOKEN }}"
  }
]
```

`scopes` lists OAuth scopes the login needs beyond gh's defaults (`repo`, `read:org`, `gist`). When an existing login is missing one, Codify runs `gh auth refresh` and you approve the new scopes in the browser. Scopes aren't checked for fine-grained tokens.

Set `hostname` to sign in to a GitHub Enterprise Server instead of github.com. Add one resource per host.

Destroying the resource logs out of that host.

## Notes

- gh doesn't offer to create and upload an SSH key during the login. Use [ssh-key](https://codifycli.com/resources/ssh-key) and [github-cli-ssh-key](https://codifycli.com/resources/github-cli-ssh-key) for that. Older gh versions (like the one in Ubuntu 22.04's apt) can't skip that step: when gh offers to upload a key, choose Skip.
