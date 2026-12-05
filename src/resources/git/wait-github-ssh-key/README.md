# wait-github-ssh-key

On a new machine, cloning private repositories over SSH only works once your SSH public key is in your GitHub account. Adding it is a manual step in GitHub's settings.

This resource pauses the apply until the key works, so the clones that come after it don't fail. Put it between creating the key and cloning. Part of the [Git group](https://codifycli.com/resources/groups/git).

## How it works

Codify checks the connection with `ssh -T git@github.com`. If GitHub doesn't accept the key, it prints your public keys and the page to add one, and waits:

```
Waiting for user to add ssh public to github
Add ssh public key to: https://github.com/settings/ssh/new
Public keys found:
key 1:
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAA... ada@example.com
Paste one of the above key/keys into github and then press any key to continue.
```

Once you've added the key and pressed a key, Codify checks again and continues when GitHub accepts it. If the key is already on GitHub, the resource is skipped.

A full GitHub SSH setup looks like this:

```json
[
  { "type": "ssh-key", "passphrase": "" },
  { "type": "ssh-config", "hosts": [{ "Host": "github.com", "AddKeysToAgent": true, "UseKeychain": true, "IdentityFile": "~/.ssh/id_ed25519" }] },
  { "type": "ssh-add", "path": "~/.ssh/id_ed25519", "appleUseKeychain": true },
  { "type": "wait-github-ssh-key" },
  { "type": "git-repository", "repository": "git@github.com:my-org/api.git", "parentDirectory": "~/projects" }
]
```

Codify orders these for you: the SSH resources run first, and repositories wait for this one.

## Notes

- With the GitHub CLI, [github-cli-ssh-key](https://codifycli.com/resources/github-cli-ssh-key) uploads the key for you and needs no manual step.
