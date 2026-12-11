Sets up [self-hosted Supabase](https://supabase.com/docs/guides/self-hosting/docker) the way the official guide does, without the copy-pasting.

**What it does**
- Installs Git, OpenSSL, jq and Docker (Docker Desktop on macOS, Docker Engine + Compose on Linux)
- Downloads the `docker/` folder of a pinned Supabase self-hosted release (`self-hosted/v0.8.5` by default)
- Generates every secret with Supabase's own scripts: Postgres password, JWT secret, Studio password, Vault, Realtime, Logflare and S3 keys, plus the new publishable/secret API keys
- Sets your public URL and app URL, then starts the stack

**You'll be asked for**
- Install folder (default `~/supabase-project`)
- Release tag
- Public URL of the API and Studio (default `http://localhost:8000`)
- Your app's URL for auth redirects (default `http://localhost:3000`)

**After it finishes**
- Studio: `http://localhost:8000` (dashboard login is in `.env`)
- Print your keys and passwords: `cd ~/supabase-project && sh run.sh secrets`
- Check health: `docker compose ps`

**Good to know**
- Needs 4 GB RAM and 40 GB of disk at minimum (8 GB and 80 GB recommended).
- Re-applying is safe: existing secrets are never regenerated.
- Sign-up emails need SMTP settings in `.env`.
- On a public server, put Caddy or Nginx with TLS in front of port 8000.
- To remove everything, including data: `cd ~/supabase-project && sh reset.sh`
