# wait-github-ssh-key

Pauses the apply until your SSH public key has been added to your GitHub account, so the git clones that follow don't fail. Use it on a new machine between creating an SSH key and cloning.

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

- With the GitHub CLI, [github-cli-ssh-key](../../github-cli/github-cli-ssh-key/README.md) uploads the key for you and needs no manual step.
