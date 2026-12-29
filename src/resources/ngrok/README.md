# ngrok

[ngrok](https://ngrok.com) creates a public web address for an app running on your own computer. A website or API you're building usually answers at `http://localhost:3000`, which is not accessible to other people. Running `ngrok http 3000` gives you an HTTPS link that forwards to it. It's commonly used to show work in progress to someone, to test a site on your phone, and to receive webhooks from services like Stripe, GitHub or Slack during development.

ngrok works only with a (free) ngrok account. You get an authtoken from the account, a long secret that the `ngrok` program sends to prove that it's you. This resource installs ngrok and can save the authtoken for you.

## How it works

On macOS it installs the `ngrok` Homebrew cask. On Linux it downloads ngrok's own build for your CPU (`ngrok-v3-stable-linux-amd64.tgz`, `-arm64`...) and installs the binary at `/usr/local/bin/ngrok`. This works on every Linux distribution. By hand:

```bash
curl -fsSL https://bin.ngrok.com/c/bNyj1mQVY4c/ngrok-v3-stable-linux-amd64.tgz | tar -xz
sudo install -m 755 ngrok /usr/local/bin/ngrok
```

You save `authtoken` with `ngrok config add-authtoken`. Because Codify passes it in an environment variable, you won't see it in the command printed by Codify. ngrok writes it to its config file:

- macOS: `~/Library/Application Support/ngrok/ngrok.yml`
- Linux: `~/.config/ngrok/ngrok.yml`

```yaml
version: "3"
agent:
    authtoken: 2abc...
```

Codify reads back the token from that file (or from `~/.ngrok2/ngrok.yml`, where ngrok 2 kept it) to see if it changed. You can find your token on the [ngrok dashboard](https://dashboard.ngrok.com/get-started/your-authtoken). Keep it in a Codify secret instead of in the config:

```json
[
  {
    "type": "ngrok",
    "authtoken": "${{ secrets.user.NGROK_AUTHTOKEN }}"
  }
]
```

## Destroying

Running `codify destroy ngrok` will remove the authtoken from `ngrok.yml` (if it's set in the config) and uninstall ngrok. On macOS this is `brew uninstall --cask --zap ngrok` which may remove ngrok's settings folder too. On Linux Codify will remove `/usr/local/bin/ngrok` and leave the rest of `ngrok.yml` intact. If ngrok was installed with apt or snap, Codify will leave it alone and print a message.

## Notes

- Anyone with the link can reach the app while `ngrok http` runs, so avoid sharing a link to anything with your real data behind it. Stop the tunnel with Ctrl-C.
- On the free plan, visitors see an ngrok warning page the first time before your app loads. Paid plans remove it and let you use your own domain.
- The authtoken works like a password for your ngrok account. If it leaks, reset it on the ngrok dashboard and update the secret.
- To reach your own computers from anywhere without making anything public, use [tailscale](https://codifycli.com/resources/tailscale).
