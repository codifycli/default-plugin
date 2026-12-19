# ngrok

[ngrok](https://ngrok.com) gives an app running on your own computer a public web address. When you build a website or an API, it usually only answers at `http://localhost:3000`, which nobody else can open. Run `ngrok http 3000` and you get an HTTPS link like `https://1a2b-203-0-113-7.ngrok-free.app` that forwards to it. People use it to show work in progress to someone, to try a site on their phone, and to receive webhooks from services like Stripe, GitHub or Slack while they develop.

ngrok only works with a (free) ngrok account. The account gives you an authtoken, a long secret that the `ngrok` program sends to prove it's yours. This resource installs ngrok and can save that authtoken for you.

## How it works

On macOS Codify installs the `ngrok` Homebrew cask. On Linux it downloads ngrok's own build for your CPU (`ngrok-v3-stable-linux-amd64.tgz`, `-arm64`...) and puts the binary at `/usr/local/bin/ngrok`, which works on every distribution. By hand that is:

```bash
curl -fsSL https://bin.ngrok.com/c/bNyj1mQVY4c/ngrok-v3-stable-linux-amd64.tgz | tar -xz
sudo install -m 755 ngrok /usr/local/bin/ngrok
```

`authtoken` is saved with `ngrok config add-authtoken`. Codify passes it in an environment variable, so it doesn't show up in the command Codify prints. ngrok writes it to its config file:

- macOS: `~/Library/Application Support/ngrok/ngrok.yml`
- Linux: `~/.config/ngrok/ngrok.yml`

```yaml
version: "3"
agent:
    authtoken: 2abc...
```

Codify reads the token back from that file (or from `~/.ngrok2/ngrok.yml`, where ngrok 2 kept it) to see whether it changed. Find yours on the [ngrok dashboard](https://dashboard.ngrok.com/get-started/your-authtoken) and keep it in a Codify secret rather than in the config:

```json
[
  {
    "type": "ngrok",
    "authtoken": "${{ secrets.user.NGROK_AUTHTOKEN }}"
  }
]
```

## Destroying

`codify destroy ngrok` takes the authtoken out of `ngrok.yml` (when the config sets one) and uninstalls ngrok: the Homebrew cask on macOS, `/usr/local/bin/ngrok` on Linux. The rest of `ngrok.yml` stays. An ngrok installed some other way, with apt or snap, is left alone with a message.

## Notes

- Anyone with the link can reach the app while `ngrok http` runs, so don't share a link to something with your real data behind it. Stop the tunnel with Ctrl-C.
- On the free plan each `ngrok http` gets a fixed address on `ngrok-free.app` and visitors see an ngrok warning page before your app. Paid plans remove the warning and allow your own domain.
- The authtoken is like a password for your ngrok account. If it leaks, reset it on the ngrok dashboard and update the secret.
- To reach your own computers from anywhere without making anything public, [tailscale](https://codifycli.com/resources/tailscale) is the better fit.
