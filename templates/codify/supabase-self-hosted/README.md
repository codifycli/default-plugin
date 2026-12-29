Supabase is a backend for apps. It provides a Postgres database, user sign-in, file storage and an API, managed from a web dashboard called Studio. Most people rent Supabase at supabase.com, but it can also be self-hosted for free using Docker, a tool for running programs in sealed-off containers.

This template is based on Supabase's [official self-hosting guide](https://supabase.com/docs/guides/self-hosting/docker). It will ask you where to put the project, what Supabase release to use, what address Supabase will be reached at, and what address your app will be reached at (where users will be redirected after signing in).

### What it does

1. **Installs Docker** along with git, openssl and jq, small tools the setup scripts need. On a Mac it then opens Docker Desktop and waits until it's ready.
   ```bash
   open -a Docker
   ```

2. **Downloads Supabase's setup files.** It fetches only the `docker` folder of Supabase's code at the release you picked, copies it to `~/supabase-project` (`~` is your home folder) and makes a settings file, `.env`, from the example one. Skipped if the folder already has them.
   ```bash
   git clone --depth=1 --filter=blob:none --no-checkout --branch self-hosted/v0.8.5 https://github.com/supabase/supabase
   cd supabase && git sparse-checkout set docker && git checkout
   cp -r docker/. ~/supabase-project && cd ~/supabase-project && cp .env.example .env
   ```

3. **Replaces the example passwords and keys** in `.env` with new random ones, using Supabase's own script. It also writes your two addresses into the file and makes it readable only by you. This only runs once, while the file still has the example values.
   ```bash
   sh utils/generate-keys.sh --update-env
   chmod 600 .env
   ```
   ```
   SUPABASE_PUBLIC_URL=http://localhost:8000
   API_EXTERNAL_URL=http://localhost:8000/auth/v1
   SITE_URL=http://localhost:3000
   ```

4. **Lets you use Docker without `sudo`** on Linux by adding you to the `docker` group. Anyone in that group can control Docker, which is as good as admin rights on the machine. Skipped if you're already in it.
   ```bash
   sudo usermod -aG docker $USER
   ```

5. **Creates the API keys** your apps use to talk to Supabase (a publishable key and a secret key), again with Supabase's script. It uses Node.js if you have version 16 or newer, and runs Node in a container if you don't.
   ```bash
   sh utils/add-new-auth-keys.sh --update-env
   ```

6. **Starts Supabase.** Studio opens at http://localhost:8000. Skipped if it's already running.
   ```bash
   sh run.sh start
   ```
   Sign in with the dashboard user and password from `.env`. `sh run.sh secrets` prints them, along with your keys.

### Before you apply

Supabase needs at least 4 GB of memory and 40 GB of free disk (better with 8 GB and 80 GB). If you're on a public server, put Caddy or Nginx with HTTPS in front of port 8000 before sharing the address.

### Uninstalling

You can run `codify uninstall @codify/supabase-self-hosted` to uninstall Docker, which will also remove all Supabase containers and their data. Make sure to back up your database first. The uninstall script will also ask if you want to remove git, openssl and jq. The setup steps above cannot be automatically undone, so `~/supabase-project` and its `.env` will remain until you delete them.
