# github-cli-ssh-key

To push and pull over SSH, GitHub needs your SSH public key. Normally you copy it into GitHub's settings page by hand.

This resource uploads the key to your account through the [GitHub CLI](https://codifycli.com/resources/github-cli) instead, so git over SSH works right after the apply. Part of the [GitHub CLI group](https://codifycli.com/resources/groups/github-cli).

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

- This replaces the manual step of [wait-github-ssh-key](https://codifycli.com/resources/wait-github-ssh-key) when you use the GitHub CLI.
- To sign commits with the key, also set `signingKey` on the [git](https://codifycli.com/resources/git) resource. Upload it under a different `title` than the authentication key: the title identifies the resource.
