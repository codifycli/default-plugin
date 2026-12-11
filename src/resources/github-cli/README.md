# github-cli

The [GitHub CLI](https://cli.github.com) (`gh`) brings GitHub to the terminal. You can open and review pull requests, manage issues and releases, watch Actions runs and call the GitHub API without opening a browser.

This resource installs `gh` and sets its global configuration, such as the editor and git protocol. Part of the [GitHub CLI group](https://codifycli.com/resources/groups/github-cli).

## How it works

Codify installs `gh` with your package manager and sets each option you give with `gh config set`. On macOS that's Homebrew. On Debian, Ubuntu, Fedora and RHEL, Codify first adds GitHub's own package repository, because the `gh` in the distributions' repositories is years behind (Ubuntu 22.04 ships 2.4):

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

`interactiveLogin` runs `gh auth login --web` after installing, which opens the browser to sign in. It's a shortcut for the most common case. For tokens, GitHub Enterprise or extra scopes, use [github-cli-auth](https://codifycli.com/resources/github-cli-auth) instead.

Destroying the resource uninstalls `gh` and removes GitHub's package repository again on Linux.

## Related resources

- [github-cli-auth](https://codifycli.com/resources/github-cli-auth) signs in to GitHub.
- [github-cli-ssh-key](https://codifycli.com/resources/github-cli-ssh-key) uploads an SSH key to your GitHub account.
- [github-cli-alias](https://codifycli.com/resources/github-cli-alias) creates `gh` aliases.
