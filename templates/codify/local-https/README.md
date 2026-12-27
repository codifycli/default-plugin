Want HTTPS on your own computer, without the "Your connection is not private" warning? This template creates a small certificate authority trusted by your computer and generates a certificate for `localhost` and a local address for your app. Use it for secure cookies, sign-in callbacks, service workers and anything else that only works over HTTPS.

It asks you where to put the certificate, how to name the local address for your app, and whether to also trust the certificate in Node.js.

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

Set your dev server to use `localhost.pem` and `localhost-key.pem`, then restart your browser. Firefox only reads its certificate store at startup.

**Do not share `rootCA-key.pem` in mkcert's folder.** Whoever holds that file can create certificates that your computer will trust for any website.

### Uninstalling

Run `codify uninstall @codify/local-https` to delete the certificate and key, remove the CA from the browsers and the system, delete mkcert's folder with the CA, uninstall mkcert and remove the `NODE_EXTRA_CA_CERTS` line. Any other certificate the CA signed stops being trusted. `certutil` stays installed.
