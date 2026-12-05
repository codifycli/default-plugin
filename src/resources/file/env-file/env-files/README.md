# env-files

Creates several env files in one project directory, for projects that use more than one (`.env`, `.env.local`, `.dev.vars` and so on).

## How it works

Each entry in `envFiles` has a `name` and either `contents` (a list of `key`/`value` pairs) or a `remoteFile` reference to a file on the Codify dashboard:

```json
[
  {
    "type": "env-files",
    "dir": "~/projects/my-worker",
    "envFiles": [
      {
        "name": ".dev.vars",
        "contents": [
          { "key": "API_TOKEN", "value": "${{ secrets.user.CF_API_TOKEN }}" },
          { "key": "ENVIRONMENT", "value": "development" }
        ]
      },
      {
        "name": ".env.production",
        "remoteFile": "codify://14d1c15b-baa9-47fb-a298-a50a9d809687:production.env"
      }
    ]
  }
]
```

Changing an entry rewrites that file. Removing an entry deletes its file on the next apply.

## Notes

- Values are sensitive: they're hidden in the plan, and env files are never imported automatically.
- [env-file](../README.md) manages a single file and has the same options.
