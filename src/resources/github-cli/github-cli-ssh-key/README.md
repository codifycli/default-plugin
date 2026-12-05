# github-cli-ssh-key

Uploads an SSH public key to your GitHub account through the [GitHub CLI](../README.md), so git over SSH works without copying the key into GitHub's settings page by hand.

## How it works

Codify checks your account's keys with `gh api` and uploads `keyFile` with the `title` you give if it isn't there yet. Set `keyType` to `signing` to upload the key as a commit signing key instead of an authentication key.

Uploading needs a scope that gh doesn't request by default (`admin:public_key`, or `admin:ssh_signing_key` for signing keys). When your login is missing it, Codify runs `gh auth refresh` and you approve the scope in the browser.

```json
[
  { "type": "github-cli" },
  { "type": "github-cli-auth" },
  { "type": "ssh-key", "passphrase": "" },
  {
    "type": "github-cli-ssh-key",
    "title": "work-laptop",
    "keyFile": "~/.ssh/id_ed25519.pub"
  }
]
```

Destroying the resource deletes the key from your GitHub account. The local key files stay.

## Notes

- This replaces the manual step of [wait-github-ssh-key](../../git/wait-github-ssh-key/README.md) when you use the GitHub CLI.
- To sign commits with the key, also set `gpg.format ssh` and `user.signingkey` in your git config.
