PostgreSQL is a free, open source database. Most web apps keep their data in a database like it, in tables you read and write with SQL. While you build an app, you run a copy of PostgreSQL on your own computer so you can try things without touching real data.

This template installs PostgreSQL so it runs in the background and starts with your computer, creates a database and a login for your app, and adds that database to DBeaver, a free app for looking at tables and running queries. It asks for the database's name, the user and password your app logs in with, and whether you want DBeaver and the pgcli terminal client.

### What it does

1. **Installs the PostgreSQL server.** On a Mac it's Homebrew's `postgresql@18`, with its `bin` folder added to your PATH and started with `brew services`. On Ubuntu and Debian, Codify adds PostgreSQL's own apt repository (apt.postgresql.org) and installs `postgresql-18`; Fedora gets the official yum repository. On Linux it also creates a superuser named after you, so `psql` works without `sudo -u postgres`.
   ```bash
   brew install postgresql@18 && brew services start postgresql@18   # macOS
   sudo apt install postgresql-18                                     # Ubuntu, after adding the repository
   ```

2. **Creates your app's login and database.** The user can create databases too, which test frameworks need. With the default answers:
   ```sql
   CREATE ROLE app LOGIN CREATEDB PASSWORD 'devpassword';
   CREATE DATABASE app_development OWNER app;
   ```
   Your app then connects with `postgres://app:devpassword@localhost:5432/app_development`.

3. **Installs DBeaver and adds the database to it**, if you asked for it (the default). On a Mac that's the `dbeaver-community` cask, on Ubuntu DBeaver's own .deb from dbeaver.io. Codify writes the connection into DBeaver's `data-sources.json` (in `~/Library/DBeaverData/workspace6/General/.dbeaver` on a Mac, `~/.local/share/DBeaverData/...` on Linux):
   ```json
   "postgres-jdbc-codify-app-development-local": {
     "provider": "postgresql",
     "driver": "postgres-jdbc",
     "name": "app_development (local)",
     "save-password": false,
     "configuration": { "host": "localhost", "port": "5432", "database": "app_development", "url": "jdbc:postgresql://localhost:5432/app_development" }
   }
   ```
   No password goes in that file. DBeaver asks for the user and password the first time you open the connection, and downloads the PostgreSQL driver after you confirm.

4. **Installs pgcli**, if you asked for it: `psql` with autocomplete and colors, from Homebrew or your Linux package manager.

### Uninstalling

`codify uninstall @codify/postgres-local` stops and uninstalls PostgreSQL and **deletes its data folder**, so your database and every other database on that server go with it. Back up anything you want to keep first with `pg_dump app_development > backup.sql`. DBeaver loses the connection Codify added and is uninstalled; connections you made yourself stay in its data folder on Linux.
