# remote-file

Some files shouldn't be committed with your config, like `.env` files, credentials and license keys. The Codify dashboard can store them for you instead.

This resource downloads a file stored on the dashboard to a local path and keeps the two in sync.

## How it works

Upload the file on the dashboard and copy its reference, which looks like `codify://<document id>:<file name>`. Then point a `remote-file` at it:

```json
[
  {
    "type": "remote-file",
    "path": "~/projects/my-app/.env",
    "remote": "codify://14d1c15b-baa9-47fb-a298-a50a9d809687:production.env"
  }
]
```

Sync works in both directions:

- `codify apply` downloads the file when the dashboard copy has changed.
- `codify refresh` and `codify import` upload local changes back to the dashboard.

Codify tracks changes with an MD5 hash that it stores in `hash`. Leave that field empty.

Set `onlyCreate` to download the file once, when it's missing, and never sync it afterwards. Use this for templates each machine customizes.

Destroying the resource moves the local file to the trash (the Recycle Bin on Windows). The dashboard copy stays.

## Notes

- On Windows, `~` in `path` is your profile folder. With WSL, add `"target": "windows"` for a file on Windows.
- You need to be logged in (`codify login`) with access to the document that holds the file.
