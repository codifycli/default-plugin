Give the app you're building a public link anyone can open, in one go. While you develop, a website or API usually only answers at an address like `http://localhost:3000`, which works on your computer and nowhere else. ngrok runs a tunnel from its servers to that port and hands you an HTTPS address that forwards to it. That's how you show work in progress to someone, open your site on your phone, or let Stripe, GitHub or Slack send webhooks to code running on your laptop.

ngrok needs a free account. This template installs ngrok, saves your account's authtoken so it's ready to use, and tells you the exact command for the port your app runs on.

### Before you apply

Sign up at [ngrok.com](https://ngrok.com) and copy your authtoken from [the dashboard](https://dashboard.ngrok.com/get-started/your-authtoken). The authtoken is a long secret that proves the ngrok on your computer belongs to your account, so treat it like a password. The template asks for it and only stores it on this computer.

### What it does

1. **Installs ngrok.** On macOS it's the `ngrok` Homebrew cask. On Linux Codify downloads ngrok's own build for your CPU and puts it at `/usr/local/bin/ngrok`, which works on any distribution. By hand:
   ```bash
   # macOS
   brew install --cask ngrok
   # Linux (amd64)
   curl -fsSL https://bin.ngrok.com/c/bNyj1mQVY4c/ngrok-v3-stable-linux-amd64.tgz | tar -xz
   sudo install -m 755 ngrok /usr/local/bin/ngrok
   ```

2. **Saves your authtoken** in ngrok's config file: `~/Library/Application Support/ngrok/ngrok.yml` on macOS, `~/.config/ngrok/ngrok.yml` on Linux (`~` is your home folder). Codify hands the token to ngrok in an environment variable, so it doesn't appear in the commands it prints. The file ends up with:
   ```yaml
   version: "3"
   agent:
       authtoken: <your token>
   ```
   By hand that's `ngrok config add-authtoken <your token>`.

3. **Adds a shell alias**, if you wanted one: `share 3000` runs `ngrok http 3000`.

When it's done, start your app, then run `ngrok http 3000` (with your port) in a second terminal and open the `https://` address it prints. While the tunnel is up, `http://localhost:4040` lists every request that came through, which helps a lot when a webhook isn't doing what you expect. Ctrl-C closes it.

Anyone who has the link can reach your app while the tunnel runs, so don't leave it open in front of anything with real data.

### Uninstalling

`codify uninstall @codify/ngrok` takes the authtoken out of `ngrok.yml` and removes ngrok: the Homebrew cask on macOS (with `--zap`, which can delete ngrok's settings folder too) or `/usr/local/bin/ngrok` on Linux. Your ngrok account and its authtoken stay valid. Reset the token on the ngrok dashboard if you want it to stop working.
