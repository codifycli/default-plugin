# mkcert

When a website uses HTTPS, the browser checks its certificate: a file that proves the site is who it says it is, signed by a certificate authority (CA) the browser trusts. On your own computer there's nobody to sign a certificate for `localhost`, so a dev server with HTTPS gets a big "Your connection is not private" warning. Yet some features only work over HTTPS: secure cookies, service workers, OAuth callbacks, camera access from another device.

[mkcert](https://github.com/FiloSottile/mkcert) fixes this by creating your own small CA and adding it to the certificates your computer trusts. Certificates it signs for `localhost` or `my-app.localhost` are then accepted by browsers, curl and most other tools, with no warning.

This resource installs mkcert, trusts its CA, and makes certificate and key files for the names you list.

## How it works

mkcert is installed with Homebrew on macOS and pacman on Arch. Other Linux distributions don't all package it, so Codify downloads the binary from mkcert's download link into `/usr/local/bin`.

With `installCa` (on by default) Codify runs `mkcert -install` in two parts:

1. As you, it creates the CA in mkcert's folder (`~/Library/Application Support/mkcert` on macOS, `~/.local/share/mkcert` on Linux) and adds it to the certificate stores of Firefox and, on Linux, Chrome. Those stores need `certutil`: Codify installs `libnss3-tools` (apt), `nss-tools` (dnf, yum) or `nss` (pacman) for it. On a Mac it installs Homebrew's `nss` only when Firefox is in `/Applications`.
2. As root, with your password, it adds the CA to the system's trusted certificates: the System keychain on macOS, the trust store under `/usr/local/share/ca-certificates`, `/etc/pki/ca-trust` or `/etc/ca-certificates` on Linux.

Each entry of `certificates` is the command you'd run in the folder:

```bash
mkcert -cert-file ~/projects/my-app/certs/localhost.pem -key-file ~/projects/my-app/certs/localhost-key.pem localhost my-app.localhost 127.0.0.1 ::1
```

```json
[
  {
    "type": "mkcert",
    "installCa": true,
    "certificates": [
      {
        "certFile": "~/projects/my-app/certs/localhost.pem",
        "domains": ["localhost", "my-app.localhost", "127.0.0.1", "::1"]
      }
    ]
  }
]
```

On later runs Codify reads the certificate. It makes a new one when the names changed, when it was signed by a different CA (you reinstalled mkcert, or the files came from another computer) or when less than 30 days are left. mkcert certificates last a little over two years.

## Destroying

Destroying deletes the certificate and key files listed in the config, removes the CA from the browser stores (`mkcert -uninstall`) and the system store (on macOS by deleting it from the System keychain, since `mkcert -uninstall` waits for a password dialog there), deletes mkcert's CA folder and then uninstalls mkcert. Any other certificate the CA signed stops being trusted. `certutil` stays installed. A mkcert that Codify didn't install is left in place.

## Notes

- **Keep `rootCA-key.pem` to yourself.** Anyone with that file can make certificates your computer trusts for any website. Never commit it or copy it to another machine. The certificate files are fine to share with your team; each person still needs their own trusted CA.
- Node.js doesn't read the system's trusted certificates. Point it at the CA with the [env-var](https://codifycli.com/resources/env-var) resource: `NODE_EXTRA_CA_CERTS="$HOME/Library/Application Support/mkcert/rootCA.pem"` on macOS, `$HOME/.local/share/mkcert/rootCA.pem` on Linux.
- Browsers send any name ending in `.localhost` to your own computer, so `my-app.localhost` works without touching `/etc/hosts`. Other made up names (`my-app.test`) need a line in `/etc/hosts`.
- Restart the browser after the first apply. Firefox only reads its store at startup.
