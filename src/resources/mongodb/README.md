# mongodb

MongoDB is a database that stores records as JSON-like documents rather than rows in tables. This means that apps can save an object as is, and add fields without a schema change. It's the "M" in the MEAN and MERN stacks and one of the most used databases for Node.js apps. Getting it on a computer takes more steps than most tools: because Homebrew dropped it after a license change, on a Mac it comes from MongoDB's own tap, and on Linux from MongoDB's apt or dnf repository with its own signing key.

This resource installs the MongoDB Community Server, including the `mongosh` shell and the database tools (`mongodump`, `mongorestore`, `mongoimport`), sets the port, and starts the server in the background so it's ready when you run your app.

## How it works

On macOS, Codify adds MongoDB's tap (`mongodb/brew`), marks it as trusted (Homebrew 5 only installs from taps you trust) and installs the `mongodb-community@<version>` formula. The formula also installs `mongosh` and `mongodb-database-tools`:

```bash
brew tap mongodb/brew
brew trust mongodb/brew
brew install mongodb/brew/mongodb-community@8.0
brew services start mongodb-community@8.0
```

For Debian, Ubuntu and derivatives it adds MongoDB's repository to `/etc/apt/sources.list.d/mongodb-org.sources` and saves the signing key in `/etc/apt/keyrings/mongodb-server-<version>.asc`. It then installs `mongodb-org` and starts the `mongod` service with `systemctl enable --now mongod`. Linux Mint and other Ubuntu based systems use the Ubuntu release they are based on. If MongoDB doesn't yet have the server for your release (new Ubuntu or Debian), it uses the packages of the newest release it supports and tells you via Codify. For Fedora, RHEL, Rocky and AlmaLinux it adds the repository to `/etc/yum.repos.d/mongodb-org.repo`. Fedora uses the RHEL 9 packages, as MongoDB doesn't build for Fedora. If you've added MongoDB's repository yourself, Codify uses your repository.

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

Connect with `mongosh --port 27018`, or from your app with `mongodb://localhost:27018/myapp`. This server is only listening on this computer (`127.0.0.1`) and has no users or passwords, which is good for development but not for a server others can reach.

## Destroying

Destroy stops and uninstalls the server. On macOS, this also uninstalls `mongosh` and the database tools, unless you installed them yourself or they are needed by another formula. On Linux, it removes the repository file and key that Codify added. It does not remove the `mongodb/brew` tap on macOS. Your databases are not deleted. On Linux, they are stored in `/var/lib/mongodb` and on macOS in `$(brew --prefix)/var/mongodb`. If you want to delete them, you can delete the folder yourself.

If you change `version`, MongoDB will be reinstalled, but the databases will be kept. Upgrades (7.0 to 8.0) work. Downgrades (8.0 to 7.0) usually won't work, because an older server cannot open data files written by a newer server.

## Notes

- Arch Linux has MongoDB only in the AUR. Install `mongodb-bin` with the [aur](https://codifycli.com/resources/aur) resource, or run MongoDB in a container with [docker-container](https://codifycli.com/resources/docker-container).
- MongoDB builds its Debian packages for x86_64 only. Ubuntu and RHEL get arm64 packages too.
- Port 27017 already taken, for example by MongoDB in Docker? Set `port` to something else.
- A GUI for browsing your data is [MongoDB Compass](https://www.mongodb.com/products/tools/compass). The VS Code extension `mongodb.mongodb-vscode` does the same inside the editor.
