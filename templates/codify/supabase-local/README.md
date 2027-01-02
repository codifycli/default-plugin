Supabase gives an app a Postgres database, user sign up and login, file storage, realtime updates and small server functions (edge functions), all behind one API. Many people use its hosted service at supabase.com. While you're building, it's much more convenient to run your own copy on your computer: you can reset the database as much as you like, test migrations before running them on real data, and work offline.

The Supabase CLI runs the whole Supabase stack inside Docker, a tool for running programs in small isolated containers, and provides the same Studio dashboard that you'd find online. This template installs Docker and the Supabase CLI, and asks whether you also want Node.js, a code editor and an AI coding agent.

### What it does

1. **Installs Docker.** On a Mac that's Docker Desktop, downloaded from Docker and installed with its command line installer. On Linux, Codify adds Docker's package repository, installs Docker Engine and Docker Compose with apt or dnf, starts the service and adds you to the `docker` group so `docker` works without `sudo`. Being in that group is as good as having admin rights on the machine, and it only takes effect after you log out and back in.

2. **Installs the Supabase CLI.** On macOS it comes from Supabase's own Homebrew tap. On Linux, Supabase's install script puts it in `~/.supabase/bin` (`~` is your home folder) and Codify adds that folder to your PATH in `~/.zshrc` or `~/.bashrc`:
   ```bash
   brew install supabase/tap/supabase                                                    # macOS
   curl -fsSL https://raw.githubusercontent.com/supabase/cli/main/install | bash -s -- --no-modify-path   # Linux
   echo 'export PATH="$PATH:$HOME/.supabase/bin"' >> ~/.bashrc
   ```
   The script downloads a program from the internet and runs it, like most Linux install instructions. You can read it at the address above first.

3. **Installs Node.js**, if you picked it. A Node.js you already have is used; otherwise nvm installs the current LTS release. That's what `supabase-js`, Supabase's JavaScript client, and frameworks like Next.js run on.

4. **Installs VS Code or Cursor** with the Deno extension (`denoland.vscode-deno`), if you chose an editor. Supabase's edge functions are written for Deno, and the extension gives them autocomplete and type checks.

5. **Installs Claude Code or Codex**, if you chose an agent.

### After you apply

Open a new terminal and make sure Docker is running (on a Mac, open Docker Desktop once). Then, in your project's folder:

```bash
supabase init     # adds a supabase folder with config.jsonc
supabase start    # starts Postgres, auth, storage, realtime and Studio
```

The first `supabase start` downloads a few gigabytes of images, so give it a while. It ends by printing your local API URL and keys, which go in your app's settings in place of the hosted ones, and Studio is at http://localhost:54323. `supabase stop` shuts everything down and keeps your data. When you're ready to go live, `supabase login` and `supabase link` connect the folder to a project on supabase.com, and `supabase db push` sends your migrations there.

### Uninstalling

`codify uninstall @codify/supabase-local` removes the Supabase CLI and Docker, along with the other tools the template installed. Removing Docker deletes every image, container and volume on the machine, including the local Supabase databases, so copy out anything you want to keep first (`supabase db dump --local -f backup.sql` in the project). Your project folders and anything on supabase.com stay as they are.
