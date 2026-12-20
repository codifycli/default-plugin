# mongodb

MongoDB is a database that stores records as JSON-like documents instead of rows in tables, so an app can save an object as it is and add fields without a schema change. It's the "M" in the MERN and MEAN stacks and one of the most used databases for Node.js apps. Getting it on a computer takes more steps than most tools: Homebrew dropped it after a license change, so it comes from MongoDB's own tap on a Mac, and on Linux from MongoDB's apt or dnf repository with its own signing key.

This resource installs MongoDB Community Server with the `mongosh` shell and the database tools (`mongodump`, `mongorestore`, `mongoimport`), sets the port and runs the server in the background so it's there whenever you start your app.

## How it works

On macOS Codify adds MongoDB's tap (`mongodb/brew`), marks it as trusted (Homebrew 5 only installs from taps you trust) and installs the `mongodb-community@<version>` formula, which also brings `mongosh` and `mongodb-database-tools`:

```bash
brew tap mongodb/brew
brew trust mongodb/brew
brew install mongodb/brew/mongodb-community@8.0
brew services start mongodb-community@8.0
```

On Debian, Ubuntu and their derivatives it adds MongoDB's repository to `/etc/apt/sources.list.d/mongodb-org.sources`, signed by the key it saves in `/etc/apt/keyrings/mongodb-server-<version>.asc`, then installs `mongodb-org` and starts the `mongod` service with `systemctl enable --now mongod`. Ubuntu based systems like Linux Mint use the Ubuntu release they're built on. When MongoDB doesn't have the server for your release yet (a new Ubuntu or Debian), the packages of the newest release it supports are used, and Codify says so. On Fedora, RHEL, Rocky and AlmaLinux the repository goes in `/etc/yum.repos.d/mongodb-org.repo`. Fedora uses the RHEL 9 packages, since MongoDB doesn't build for Fedora. If you already added MongoDB's repository yourself, Codify uses yours.

- `version` picks the release series, `8.0` (the default) or `7.0`. Each series gets bug fixes from its own repository or formula.
- `port` is written to `net.port` in `mongod.conf` (`/etc/mongod.conf` on Linux, `$(brew --prefix)/etc/mongod.conf` on macOS), and a running server is restarted to pick it up.
- `autoStart: false` leaves the server stopped and keeps it from starting with the computer.

```json
{
  "type": "mongodb",
  "version": "8.0",
  "port": 27018
}
```

Then connect with `mongosh --port 27018`, or from your app with `mongodb://localhost:27018/myapp`. The server only listens on this computer (`127.0.0.1`) and has no users or passwords: fine for development, not for a server others can reach.

## Destroying

Destroy stops the server and uninstalls it. On macOS `mongosh` and the database tools go too, unless you installed them yourself or another formula needs them. On Linux the repository file and key Codify added are removed. The `mongodb/brew` tap stays on macOS. Your databases stay: in `/var/lib/mongodb` on Linux and `$(brew --prefix)/var/mongodb` on macOS. Delete that folder yourself if you want them gone.

Changing `version` reinstalls MongoDB and keeps the databases. Going up (7.0 to 8.0) works. Going back down usually doesn't, since an older server can't open data files a newer one has written.

## Notes

- Arch Linux has MongoDB only in the AUR. Install `mongodb-bin` with the [aur](https://codifycli.com/resources/aur) resource, or run MongoDB in a container with [docker-container](https://codifycli.com/resources/docker-container).
- MongoDB builds its Debian packages for x86_64 only. Ubuntu and RHEL get arm64 packages too.
- Port 27017 already taken, for example by MongoDB in Docker? Set `port` to something else.
- A GUI for browsing your data is [MongoDB Compass](https://www.mongodb.com/products/tools/compass). The VS Code extension `mongodb.mongodb-vscode` does the same inside the editor.
