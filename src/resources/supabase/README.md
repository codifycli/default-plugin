# supabase

[Supabase](https://supabase.com) is a backend for web and mobile apps built on Postgres. A project comes with a database, user sign up and login, file storage, realtime updates and edge functions, and your app talks to it through client libraries or plain SQL. Many people use it as an open source alternative to Firebase.

The Supabase CLI runs all of that on your own computer in Docker containers, so you can build and test against a real stack without touching your hosted project. It also writes database migrations, generates TypeScript types from your tables and pushes changes to a project on supabase.com. This resource installs the CLI.

## How it works

```json
[
  { "type": "docker" },
  { "type": "supabase", "dependsOn": ["docker"] }
]
```

On macOS Codify installs the `supabase` formula from Supabase's own Homebrew tap, the one its docs recommend:

```bash
brew install supabase/tap/supabase
```

Supabase doesn't publish apt or dnf packages, so on Linux Codify runs its install script. The script puts the CLI in `~/.supabase/bin` (or `SUPABASE_INSTALL_DIR` when that's set), and Codify adds that folder to PATH in your shell startup file:

```bash
curl -fsSL https://raw.githubusercontent.com/supabase/cli/main/install | bash -s -- --no-modify-path --version 2.98.0
echo 'export PATH="$PATH:$HOME/.supabase/bin"' >> ~/.zshrc
```

Codify looks up the newest release first and passes it with `--version`. Open a new terminal afterwards so `supabase` is found.

The CLI needs a container runtime for the local stack. Add [docker](https://codifycli.com/resources/docker) to the config and it's set up first. Then, in your project folder:

```bash
supabase init     # writes supabase/config.jsonc (config.toml before CLI 3)
supabase start    # pulls the images and starts Postgres, auth, storage and Studio
```

`supabase start` prints the local API URL, the keys and the address of Studio (http://localhost:54323). The first start downloads a few gigabytes of images.

## Destroying

Destroying uninstalls the Homebrew formula (macOS) or deletes `~/.supabase/bin` and its PATH line (Linux). Your projects' `supabase` folders stay, and so do the Docker containers and volumes of any local stack you started. Run `supabase stop --no-backup` in a project before uninstalling if you want its local database gone. `~/.supabase` keeps the access token from `supabase login`.

## Notes

- `supabase login` (a browser login) is only needed to link a hosted project with `supabase link` and push to it. The local stack works without an account.
- The [supabase-local template](https://codifycli.com/templates/codify/supabase-local) installs Docker, the CLI, Node.js and an editor in one go.
- To host Supabase yourself on a server instead of using the CLI, see the [supabase-self-hosted template](https://codifycli.com/templates/codify/supabase-self-hosted).
