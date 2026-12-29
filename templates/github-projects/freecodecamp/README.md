freeCodeCamp is a free website that teaches millions of people to code. All of its code is open source on GitHub, and anyone can help fix bugs or write new lessons. To work on it you run the whole site on your own computer: the website, the API behind it and a MongoDB database, plus a fake mail server that catches the emails the site sends.

This template sets up the code and environment the same way freeCodeCamp contributors do. It downloads the code, starts the database and mail server in Docker, installs the dependencies and populates the database with a demo user, so that you can run `pnpm develop` and see the full site at http://localhost:8000. You can choose where to put the code and whether to include the demo user.

### What it does

1. **Install Docker.** Docker runs programs in sealed-off containers. On a Mac that's Docker Desktop, and Codify opens it and waits until it's ready. On Linux, Codify first installs `git`, `curl`, `build-essential` and `python3` with apt, then adds Docker's package repository, installs Docker Engine and adds you to the `docker` group. Anyone in that group can control Docker, which is as good as admin rights on the machine.
   ```bash
   open -a Docker   # macOS
   ```

2. **Install Node.js and pnpm.** freeCodeCamp needs Node.js 26 or newer. If nvm already has one, Codify keeps it. Otherwise nvm installs the newest LTS (long-term support) release and makes it the default. pnpm installs the project's packages and switches itself to the version the project asks for.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts            # only when no installed version is 26 or newer
   nvm alias default 'lts/*'    # only when your default is older than 26
   curl -fsSL https://get.pnpm.io/install.sh | sh -
   ```

3. **Download freeCodeCamp's code** into `~/projects/freeCodeCamp` (`~` is your home folder).
   ```bash
   git clone https://github.com/freeCodeCamp/freeCodeCamp.git ~/projects/freeCodeCamp
   ```

4. **Create the settings file** `.env` from the project's example, which already works for local development. This is skipped if you already have a `.env`.
   ```bash
   cd ~/projects/freeCodeCamp
   cp sample.env .env
   ```

5. **Start MongoDB and Mailpit** with the project's own Docker files. MongoDB runs as a replica set, which freeCodeCamp needs, and the `setup` container switches that on. Mailpit shows every email the site sends at http://localhost:8025. Both start again on their own after a reboot. On Linux this runs as root, because Docker only lets you in without `sudo` after you log in again. This is skipped when Mailpit is already answering and MongoDB's replica set is running.
   ```bash
   docker compose -f docker/docker-compose.yml -f docker/docker-compose.ports.yml up -d --wait db mailpit
   docker compose -f docker/docker-compose.yml -f docker/docker-compose.ports.yml up setup
   ```
   The ports file opens MongoDB on port 27017 and Mailpit on 1025 and 8025 to your whole network, and the database has no password. On shared Wi-Fi, anyone on the same network can reach the database.

6. **Install the dependencies** exactly as the lockfile lists them. This runs again when the lockfile changes.
   ```bash
   pnpm install --frozen-lockfile
   ```

7. **Add the demo user** if you said yes. `pnpm seed` builds the curriculum first, so it takes a few minutes. Codify leaves a marker file in `.git` so this only runs once.
   ```bash
   pnpm seed
   ```

Run `pnpm develop` in the project folder and open http://localhost:8000.

### Uninstalling

`codify uninstall @codify/freecodecamp` uninstalls Docker, and the MongoDB database goes with it. It also removes nvm with every Node.js version it installed, and pnpm, and on Linux it offers to remove the apt packages. The steps that ran commands can't be undone. The `~/projects/freeCodeCamp` folder is never deleted, so remove it yourself if you're done with it.
