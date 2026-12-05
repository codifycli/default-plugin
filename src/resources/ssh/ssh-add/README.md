# ssh-add

Loads an SSH private key into the ssh-agent, so you're only asked for its passphrase once instead of on every connection.

## How it works

On macOS, Codify runs `ssh-add` for the key. With `appleUseKeychain`, the passphrase is saved in the macOS Keychain (`ssh-add --apple-use-keychain`), so the key is loaded again after a restart without asking.

On Linux, the ssh-agent doesn't survive a logout. Codify adds lines to your shell startup file that start an agent when needed and load the key in every new shell.

```json
[
  { "type": "ssh-key", "passphrase": "${{ secrets.user.SSH_PASSPHRASE }}" },
  { "type": "ssh-add", "path": "~/.ssh/id_ed25519", "appleUseKeychain": true }
]
```

Destroying the resource removes the key from the agent (and the startup lines on Linux).

## Notes

- `appleUseKeychain` only works for keys with a passphrase, and only on macOS.
- To have keys loaded on first use instead, set `AddKeysToAgent` and `UseKeychain` for the host in [ssh-config](../ssh-config/README.md).
