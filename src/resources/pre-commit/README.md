# pre-commit

Git can run a script of your choice right before it makes a commit, called a hook. [pre-commit](https://pre-commit.com) manages those scripts for you. Each repository lists the checks it wants in a `.pre-commit-config.yaml` file (a linter like Ruff or ESLint, a formatter, a check for stray secrets or huge files), and pre-commit downloads them and runs them on the files you're about to commit. If a check fails or fixes something, the commit stops so you can look. Teams use it so the same checks run on everyone's machine before code reaches review.

Installing pre-commit isn't enough on its own: every clone needs `pre-commit install` once, and that is the step people forget. This resource installs pre-commit and installs the hook in the repositories you list.

## How it works

```json
[
  {
    "type": "pre-commit",
    "repositories": ["~/projects/my-app", "~/projects/api"]
  }
]
```

Codify installs pre-commit with your package manager (Homebrew on macOS, apt, dnf or pacman on Linux). Then, in each repository, it runs:

```bash
cd ~/projects/my-app
pre-commit install
```

That writes `.git/hooks/pre-commit`. Codify finds the hook with `git rev-parse --git-path hooks/pre-commit`, so worktrees work too, and treats a repository as set up when that file is the one pre-commit wrote.

When a repository has no `.pre-commit-config.yaml`, pre-commit's hook refuses every commit. So Codify writes a starter config there first, with the hooks `pre-commit sample-config` suggests:

```yaml
repos:
  - repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v5.0.0
    hooks:
      - id: trailing-whitespace
      - id: end-of-file-fixer
      - id: check-yaml
      - id: check-added-large-files
```

Commit it so the rest of the team gets the same checks, or set `createConfig` to `false` and write your own (the [file](https://codifycli.com/resources/file) resource can write it before the hook is installed). A config that is already there is never touched.

The hooks themselves are downloaded the first time they run, into `~/.cache/pre-commit`, so the first commit after setup takes longer.

## Destroying

`codify destroy pre-commit` asks which repositories to take the hook out of, or whether to remove pre-commit. Either way it runs `pre-commit uninstall` in each listed repository, which deletes the hook and puts back a hook you had before. The `.pre-commit-config.yaml` files stay, since they belong to the repositories. Removing pre-commit also uninstalls the package but leaves `~/.cache/pre-commit`; run `pre-commit clean` first if you want that space back.

## Notes

- The folders must be Git repositories already. Clone them first with [git-repository](https://codifycli.com/resources/git-repository), which Codify applies before this resource when both are in the config.
- pre-commit refuses to install when `core.hooksPath` is set in your Git config (some tools like Husky set it). Unset it, or let that tool run the hooks.
- `git commit --no-verify` skips the hooks for one commit.
