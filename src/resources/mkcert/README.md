# mkcert

When you load a website over HTTPS, the browser checks its certificate: a file that proves that the site is who it says it is, signed by a certificate authority (CA) the browser trusts. When you load a dev server over HTTPS on your own computer, there's nobody to sign a certificate for `localhost`, so you get a big "Your connection is not private" warning. But some features only work over HTTPS, like secure cookies, service workers, OAuth callbacks, or camera access from another device.

[mkcert](https://github.com/FiloSottile/mkcert) solves this by creating your own small CA and adding it to your computer's trusted certificates. When it creates a certificate for `localhost` or `my-app.localhost`, browsers, curl and most other tools will accept it without a warning.

This resource installs mkcert, trusts its CA, and creates certificate and key files for the names you specify.

## How it works

On macOS, mkcert is installed via Homebrew. On Arch, it's installed via pacman. Because mkcert isn't packaged for all Linux distributions, Codify downloads the binary from mkcert's download link to `/usr/local/bin`.

If `installCa` is on (the default), Codify runs `mkcert -install` in two parts:

1. As you, it creates the CA in mkcert's folder (`~/Library/Application Support/mkcert` on macOS, `~/.local/share/mkcert` on Linux) and adds it to the certificate stores of Firefox and, on Linux, Chrome. Those stores need `certutil`. Codify installs `libnss3-tools` (apt), `nss-tools` (dnf, yum) or `nss` (pacman) for it. On a Mac it installs Homebrew's `nss` only when Firefox is in `/Applications`.
2. As root, with your password, it adds the CA to the system's trusted certificates: the System keychain on macOS, the trust store under `/usr/local/share/ca-certificates`, `/etc/pki/ca-trust` or `/etc/ca-certificates` on Linux.

The `certificates` entries are the commands you would run in the folder:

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

On subsequent runs Codify reads the certificate, and creates a new one if the names changed, if it was signed by a different CA (for example, because you reinstalled mkcert or the files came from another computer), or if it has less than 30 days left. mkcert certificates are valid for a little over two years.

## Destroying

Destroying deletes the certificate and key files listed in the config, removes the CA from the browser stores (`mkcert -uninstall`) and system store (on macOS, deletes it from the System keychain because `mkcert -uninstall` waits for a password dialog), deletes mkcert's CA folder, then uninstalls mkcert. Any other certificate signed by the CA is no longer trusted. It leaves `certutil` installed. It leaves mkcert in place if it wasn't installed by Codify.

## Notes

- **Keep `rootCA-key.pem` to yourself.** Anyone with that file can make certificates your computer trusts for any website. Never commit it or copy it to another machine. The certificate files are fine to share with your team. Each person still needs their own trusted CA.
- Node.js doesn't read the system's trusted certificates. Point it at the CA with the [env-var](https://codifycli.com/resources/env-var) resource: `NODE_EXTRA_CA_CERTS="$HOME/Library/Application Support/mkcert/rootCA.pem"` on macOS, `$HOME/.local/share/mkcert/rootCA.pem` on Linux.
- Browsers send any name ending in `.localhost` to your own computer, so `my-app.localhost` works without touching `/etc/hosts`. Other made up names (`my-app.test`) need a line in `/etc/hosts`.
- Restart the browser after the first apply. Firefox only reads its store at startup.
