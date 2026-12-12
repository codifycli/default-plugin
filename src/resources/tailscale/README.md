# tailscale

[Tailscale](https://tailscale.com) puts your computers, servers and phones on one private network, called a tailnet. Each device gets a fixed address (and a name like `work-laptop`) that works from anywhere: you can SSH into your home server from a café or open a dev server running on your desktop from your laptop, without opening ports on your router. It is built on WireGuard, and signing in with Google, GitHub or Microsoft decides which tailnet a device joins.

This resource installs Tailscale, starts it, signs the computer in and sets the options people change first: its name, reaching subnets behind a subnet router, and on Linux the Tailscale SSH server and running `tailscale` without sudo.

## How it works

```json
[
  {
    "type": "tailscale",
    "hostname": "work-laptop",
    "acceptRoutes": true
  },
  {
    "type": "tailscale",
    "os": ["linux"],
    "authKey": "${{ secrets.user.TAILSCALE_AUTH_KEY }}",
    "hostname": "home-server",
    "ssh": true,
    "operator": true
  }
]
```

**macOS.** Codify installs Tailscale's standalone app, the variant Tailscale recommends. It downloads the newest `Tailscale-<version>-macos.zip` listed on https://pkgs.tailscale.com/stable/ and copies `Tailscale.app` into `/Applications` (the same app as the `.pkg` there, without the installer scripts). The first time the app opens, macOS asks you to allow its VPN configuration and network extension. Codify opens the app and waits for you while you click Allow. The CLI is inside the app, at `/Applications/Tailscale.app/Contents/MacOS/Tailscale`. Codify runs it with `TAILSCALE_BE_CLI=1` so it acts as the CLI.

**Linux.** Codify runs Tailscale's install script (`curl -fsSL https://tailscale.com/install.sh | sh`), which adds Tailscale's apt or dnf repository and installs the `tailscale` package from it, so updates come with your normal system updates. On Arch it installs `tailscale` from the official repositories. Then it starts the daemon and turns it on at boot:

```bash
sudo systemctl enable --now tailscaled
```

**Settings** are applied with `tailscale set`, which changes only the options you list:

```bash
sudo tailscale set --hostname='home-server' --accept-routes=true --ssh=true --operator='ada'
```

They're read back with `tailscale debug prefs` on every run, so a change made in the app or by hand shows up in the plan.

**Signing in** (`connect`, on unless you set it to `false`) runs `tailscale up`. Without an `authKey`, it prints a link: open it in any browser, sign in and the apply carries on. With an `authKey` (made in the admin console under Settings, Keys) the computer joins without a browser, which is how you set up servers and VMs. The key is only used for signing in and isn't stored in Codify's state. `connect: false` doesn't sign anyone out: it only skips the sign-in.

## Destroying

Destroying signs the computer out (`tailscale logout`), which expires its key, then removes Tailscale. On macOS the app is quit and deleted, and the network extension is unloaded at the next restart. On Linux the daemon is stopped and disabled, the package is uninstalled and Tailscale's apt or dnf repository file is removed. `/var/lib/tailscale` stays. The device stays listed in the [admin console](https://login.tailscale.com/admin/machines) until you remove it there.

If you're connected to the machine over Tailscale (Tailscale SSH or an SSH session to its tailnet address), destroying cuts that connection.

## Notes

- `ssh` and `operator` only work on Linux. The macOS app can't run a Tailscale SSH server, and an apply that sets either on macOS stops with an error. Add `"os": ["linux"]` to the block if you share a config between both.
- `operator` lets your user run `tailscale up`, `down` and `set` without sudo. Without it, those commands need sudo on Linux.
- Tailscale says not to run the open source `tailscaled` from Homebrew next to the app on a Mac. If `tailscaled` is installed, Codify stops instead of adding the app.
- Who can reach which device, and who may use Tailscale SSH, is set in your tailnet's access controls in the admin console, not on the device.
- Without systemd (some containers, WSL without systemd turned on), Codify installs Tailscale but can't start the daemon. Start `tailscaled` yourself and apply again to sign in.
