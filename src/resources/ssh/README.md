# ssh-key

Generates an SSH key pair with `ssh-keygen`, for signing in to servers and to git hosts such as GitHub.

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

## Notes

- Back up keys you care about before destroying. Codify deletes them for good.
- The usual next steps are [ssh-config](ssh-config/README.md) and [ssh-add](ssh-add/README.md), then uploading the public key to GitHub with [wait-github-ssh-key](../git/wait-github-ssh-key/README.md) or [github-cli-ssh-key](../github-cli/github-cli-ssh-key/README.md).
