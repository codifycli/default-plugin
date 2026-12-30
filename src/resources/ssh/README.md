# ssh-key

SSH keys let you sign in to servers, and to git hosts like GitHub, without a password. A key comes in a pair: a private key that stays on your machine and a public key that you give to the servers you use.

This resource generates a key pair with `ssh-keygen`. Part of the [SSH group](https://codifycli.com/resources/groups/ssh).

## How it works

Codify creates the private key at `folder/fileName` (`~/.ssh/id_<keyType>` by default) and the public key next to it with a `.pub` extension. `keyType` defaults to `ed25519`, which is what GitHub and most servers recommend.

`passphrase` is required so that choosing no passphrase is a deliberate decision. Use `""` for a key without one:

```json
[
  {
    "type": "ssh-key",
    "comment": "ada@work-laptop",
    "passphrase": ""
  }
]
```

To avoid putting a real passphrase in the config, ask for it with a `sensitive` variable, or save it on the dashboard and reference it with `${{ secrets.user.NAME }}`.

Changing `comment` or `passphrase` updates the existing key in place. Changing the key type, size or location creates a new key. Destroying the resource deletes both key files.

`codify import ssh-key` finds the key pairs in `~/.ssh`.

On Windows, Codify runs the `ssh-keygen` of the OpenSSH Client that comes with Windows 10 and 11, and `~/.ssh` is `%USERPROFILE%\.ssh`. ssh-keygen gives the private key file permissions only you can read, which Windows' ssh requires. In WSL, the Linux home folder has its own `~/.ssh`: with WSL, add `"target": "windows"` for a key on Windows.

## Notes

- Back up keys you care about before destroying. Codify deletes them for good.
- The usual next steps are [ssh-config](https://codifycli.com/resources/ssh-config) and [ssh-add](https://codifycli.com/resources/ssh-add), then uploading the public key to GitHub with [wait-github-ssh-key](https://codifycli.com/resources/wait-github-ssh-key) or [github-cli-ssh-key](https://codifycli.com/resources/github-cli-ssh-key).
