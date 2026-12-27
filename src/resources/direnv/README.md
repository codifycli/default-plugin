# direnv

Environment variables are how projects usually store their settings: a database URL, an API key, the port to run on. [direnv](https://direnv.net) loads them for you. When you `cd` into a folder with an `.envrc` file, direnv runs it and keeps the variables it exports. When you leave the folder, they're gone again, so one project's `DATABASE_URL` never ends up in the next one.

This resource installs direnv, adds its hook to your shell startup file and sets the two options people change first: loading plain `.env` files, and folders that load without asking.

## How it works

```json
[
  {
    "type": "direnv",
    "loadDotenv": true,
    "trustedDirectories": ["~/projects"]
  }
]
```

Codify installs direnv via your package manager (Homebrew on macOS, apt or dnf on Linux), then appends `eval "$(direnv hook zsh)"` (or `bash`) to your `.zshrc` or `.bashrc`. This is the step people often miss when installing direnv by hand, and without it direnv won't do anything. If you already have a direnv hook in one of your startup files, Codify won't add another one. Set `shellHook` to `false` if you want to manage the hook yourself.

The other two go in `~/.config/direnv/direnv.toml` (under `$XDG_CONFIG_HOME` if you set it):

- `loadDotenv` sets `load_dotenv` in `[global]`. direnv then also reads `.env` files, so a project that only has a `.env` works without writing an `.envrc`.
- `trustedDirectories` adds folders to `prefix` in `[whitelist]`. Normally direnv refuses to run a new or changed `.envrc` until you run `direnv allow` in that folder. That check stops a repository you just cloned from running commands in your shell. Files in a trusted folder (and every folder under it) skip it. Codify writes the folders as full paths.

Codify preserves other keys in `direnv.toml`, but not comments, since it rewrites the file when it changes it. Folders you add to the list by hand remain. Removing a folder from `trustedDirectories` removes it from the file on the next apply.

After the first apply, open a new terminal so the hook loads.

## Destroying

This removes the hook line from your startup files and uninstalls direnv. It does not remove `direnv.toml` or the list of folders that you have approved with `direnv allow` (in `~/.local/share/direnv`). If you reinstall direnv, it will be in the same state as before.

## Notes

- Only list folders in `trustedDirectories` that hold your own code. If you clone other people's projects into the same folder, leave it empty and run `direnv allow` once per project.
- The hook works with zsh and bash. With fish or another shell the apply stops with an error. Follow [direnv's hook guide](https://direnv.net/docs/hook.html) for your shell and set `shellHook` to `false`.
- For variables you want in every terminal, not per project, use [env-vars](https://codifycli.com/resources/env-vars). To write an `.env` file for a project, use [env-file](https://codifycli.com/resources/env-file).
