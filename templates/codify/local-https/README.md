Get HTTPS working on your own computer with no "Your connection is not private" warning. This template sets up a small certificate authority that your computer trusts and makes a certificate for `localhost` and a local address for your app. That's what you need for secure cookies, sign-in callbacks, service workers and anything else that only works over HTTPS.

It asks where to put the certificate, what to call your app's local address, and whether Node.js should trust it too.

### What it does

1. **Installs mkcert**, the tool that does the work, with Homebrew on macOS and pacman on Arch. On other Linux systems Codify downloads it from mkcert's download link into `/usr/local/bin`.
   ```bash
   brew install mkcert
   ```

2. **Creates the certificate authority and trusts it.** A certificate authority (CA) signs certificates, and browsers accept a certificate when they trust the CA that signed it. mkcert creates its own CA in `~/Library/Application Support/mkcert` on macOS or `~/.local/share/mkcert` on Linux (`~` is your home folder). It adds the CA to Firefox's own certificate store and, on Linux, Chrome's, installing `certutil` for that when needed. Then, with your password, it adds the CA to the system's trusted certificates: the System keychain on macOS, the system trust store on Linux.
   ```bash
   mkcert -install
   ```

3. **Makes the certificate** in the folder you picked (`~/certs` by default). It's valid for `localhost`, `127.0.0.1`, `::1`, `<name>.localhost` and every address under it, like `api.<name>.localhost`. Browsers send any `.localhost` address to your own computer, so you don't need to edit `/etc/hosts`. Codify makes it again when it's less than 30 days from expiring.
   ```bash
   mkcert -cert-file ~/certs/localhost.pem -key-file ~/certs/localhost-key.pem localhost 127.0.0.1 ::1 my-app.localhost "*.my-app.localhost"
   ```

4. **Makes Node.js trust it** (on by default). Node.js ignores the certificates your computer trusts, so Codify adds this line to `~/.zshrc` or `~/.bashrc`:
   ```bash
   export NODE_EXTRA_CA_CERTS="$HOME/Library/Application Support/mkcert/rootCA.pem"
   ```
   On Linux the path is `$HOME/.local/share/mkcert/rootCA.pem`.

Point your dev server at `localhost.pem` and `localhost-key.pem`, and restart your browser once: Firefox only reads its certificates at startup.

**Keep `rootCA-key.pem` in mkcert's folder to yourself.** Anyone with that file can make certificates your computer trusts for any website.

### Uninstalling

`codify uninstall @codify/local-https` deletes the certificate and key, removes the CA from the browsers and the system, deletes mkcert's folder with the CA, uninstalls mkcert and removes the `NODE_EXTRA_CA_CERTS` line. Any other certificate the CA signed stops being trusted. `certutil` stays installed.
