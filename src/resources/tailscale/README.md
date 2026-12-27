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

**macOS.** Codify installs the standalone Tailscale app, which is the variant Tailscale recommends. It downloads the newest `Tailscale-<version>-macos.zip` from https://pkgs.tailscale.com/stable/ and copies `Tailscale.app` into `/Applications`. This is the same app as the `.pkg` on that page, but without the installer scripts. When the app is opened for the first time, macOS asks you to allow its VPN configuration and network extension. Codify opens the app and waits for you to click Allow. The CLI is bundled in the app, at `/Applications/Tailscale.app/Contents/MacOS/Tailscale`. Codify runs it with `TAILSCALE_BE_CLI=1` so that it acts as the CLI.

**Linux.** Codify uses Tailscale's install script (`curl -fsSL https://tailscale.com/install.sh | sh`) to add Tailscale's apt or dnf repository and install the `tailscale` package, so updates come with your normal system updates. On Arch, it installs `tailscale` from the official repositories. It then starts the daemon and enables it at boot:

```bash
sudo systemctl enable --now tailscaled
```

Use `tailscale set` to apply **settings**. Only the options you list are changed:

```bash
sudo tailscale set --hostname='home-server' --accept-routes=true --ssh=true --operator='ada'
```

Every run reads them back with `tailscale debug prefs`, so the plan reflects changes made by hand or in the app.

**Signing in** (`connect`, on unless set to `false`) runs `tailscale up`. If you don't provide an `authKey`, it prints a link that you can open in any browser. Sign in and the apply carries on. If you provide an `authKey` (generated in the admin console under Settings, Keys), the computer joins without a browser, which is how you set up servers and VMs. The key is only used for signing in and isn't stored in Codify's state. Setting `connect: false` doesn't sign anyone out. It only skips the sign-in step.

## Destroying

Destroying signs the computer out of Tailscale (`tailscale logout`), which expires its key, then removes Tailscale. On macOS, the app is quit and deleted, and the network extension is unloaded at the next restart. On Linux, the daemon is stopped and disabled, the package is uninstalled, and the Tailscale apt or dnf repository file is removed. The `/var/lib/tailscale` directory is left intact. The device remains listed in the [admin console](https://login.tailscale.com/admin/machines) until removed there.

If you are connected to the machine via Tailscale (an SSH session to its tailnet address, or Tailscale SSH), you will lose that connection when you destroy.

## Notes

- `ssh` and `operator` only work on Linux. The macOS app can't run a Tailscale SSH server, and an apply that sets either on macOS stops with an error. Add `"os": ["linux"]` to the block if you share a config between both.
- `operator` lets your user run `tailscale up`, `down` and `set` without sudo. Without it, those commands need sudo on Linux.
- Tailscale says not to run the open source `tailscaled` from Homebrew next to the app on a Mac. If `tailscaled` is installed, Codify stops instead of adding the app.
- Who can reach which device, and who may use Tailscale SSH, is set in your tailnet's access controls in the admin console, not on the device.
- Without systemd (some containers, WSL without systemd turned on), Codify installs Tailscale but can't start the daemon. Start `tailscaled` yourself and apply again to sign in.
