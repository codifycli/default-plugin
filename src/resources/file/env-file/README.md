# env-file

Many projects read settings like API keys, database URLs and feature flags from a `.env` file at startup. The file usually isn't committed to git, so every new machine needs it written by hand.

This resource creates a `.env` file in a project directory and keeps its variables in sync with your config. Part of the [Env files group](https://codifycli.com/resources/groups/env-file).

## How it works

Give the directory and the variables. The file is called `.env` unless you set `filename` (for example `.env.local` or `.dev.vars`):

```json
[
  {
    "type": "env-file",
    "dir": "~/projects/my-app",
    "contents": [
      { "key": "DATABASE_URL", "value": "postgres://localhost:5432/my_app" },
      { "key": "STRIPE_SECRET_KEY", "value": "${{ secrets.user.STRIPE_TEST_KEY }}" }
    ]
  }
]
```

Codify writes one `KEY=value` line per entry. Changing a value or removing an entry updates the file on the next apply. Destroying the resource deletes the file.

Instead of `contents`, `remoteFile` downloads the whole file from the Codify dashboard (`codify://<document id>:<file name>`), like [remote-file](https://codifycli.com/resources/remote-file). `contents` and `remoteFile` can't be used together.

## Notes

- Values are sensitive: they're hidden in the plan, and env files are never imported automatically. Keep secrets out of the config with `${{ secrets.user.NAME }}` references to values saved on the dashboard.
- Run this after the project exists, for example after a [git-repository](https://codifycli.com/resources/git-repository).
- For several env files in the same directory, use [env-files](https://codifycli.com/resources/env-files).
