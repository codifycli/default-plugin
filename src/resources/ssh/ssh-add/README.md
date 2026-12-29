# ssh-add

An SSH key protected by a passphrase asks for it every time it's used. The ssh-agent keeps unlocked keys in memory, and on macOS it can store the passphrase in the Keychain.

This resource loads a private key into the agent, so you're only asked for the passphrase once instead of on every connection. Part of the [SSH group](https://codifycli.com/resources/groups/ssh).

## How it works

On macOS, Codify runs `ssh-add` for the key. With `appleUseKeychain`, the passphrase is saved in the macOS Keychain (`ssh-add --apple-use-keychain`), so the key is loaded again after a restart without asking.

On Linux, the ssh-agent doesn't survive a logout. Codify adds lines to your shell startup file that start an agent when needed and load the key in every new shell.

On Windows, the agent is the OpenSSH Authentication Agent service (`ssh-agent`), which is off by default. If it isn't running, Codify sets it to start with Windows and starts it, which needs administrator rights. Then it runs `ssh-add` for the key and asks you for the passphrase. The Windows agent stores the keys it is given, encrypted for your account, so they are still loaded after a restart and no startup file is needed.

```json
[
  { "type": "ssh-key", "passphrase": "${{ secrets.user.SSH_PASSPHRASE }}" },
  { "type": "ssh-add", "path": "~/.ssh/id_ed25519", "appleUseKeychain": true }
]
```

Destroying the resource removes the key from the agent (and the startup lines on Linux).

## Notes

- `appleUseKeychain` only works for keys with a passphrase, and only on macOS.
- Git for Windows uses its own ssh, which doesn't talk to the Windows agent. To have git use the agent, set `core.sshCommand` to `C:/Windows/System32/OpenSSH/ssh.exe` (`git config --global core.sshCommand C:/Windows/System32/OpenSSH/ssh.exe`).
- With WSL, add `"target": "windows"` to load a key into the Windows agent. WSL has agents of its own.
- To have keys loaded on first use instead, set `AddKeysToAgent` and `UseKeychain` for the host in [ssh-config](https://codifycli.com/resources/ssh-config).
