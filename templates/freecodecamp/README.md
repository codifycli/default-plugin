Sets up a local development copy of [freeCodeCamp](https://github.com/freeCodeCamp/freeCodeCamp).

**What it does:** installs Docker, Node LTS and pnpm; clones the repo; copies `sample.env` to `.env`; starts MongoDB (as a replica set) and Mailpit with Docker Compose; installs dependencies; and optionally seeds a demo user with `pnpm seed`.

**After applying:** run `pnpm develop` in the project, then open http://localhost:8000 (API on :3000, test inbox on http://localhost:8025).

After a reboot, start the database again with `docker compose -f docker/docker-compose.yml -f docker/docker-compose.ports.yml up -d`.
