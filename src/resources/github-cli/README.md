# github-cli

Installs the [GitHub CLI](https://cli.github.com) (`gh`) and sets its global configuration.

## How it works

Codify installs `gh` with your package manager (Homebrew on macOS) and sets each option you give with `gh config set`:

```json
[
  {
    "type": "github-cli",
    "gitProtocol": "ssh",
    "editor": "nvim",
    "interactiveLogin": true
  }
]
```

`gitProtocol` decides whether `gh repo clone` and git operations through gh use HTTPS or SSH. `editor`, `pager` and `browser` override the programs gh opens, and `prompt` turns gh's interactive prompts off for scripts.

`interactiveLogin` runs `gh auth login --web` after installing, which opens the browser to sign in. It's a shortcut for the most common case. For tokens, GitHub Enterprise or extra scopes, use [github-cli-auth](github-cli-auth/README.md) instead.

Destroying the resource uninstalls `gh`.

## Related resources

- [github-cli-auth](github-cli-auth/README.md) signs in to GitHub.
- [github-cli-ssh-key](github-cli-ssh-key/README.md) uploads an SSH key to your GitHub account.
- [github-cli-alias](github-cli-alias/README.md) creates `gh` aliases.
