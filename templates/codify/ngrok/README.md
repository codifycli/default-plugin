Give the app you're building a public link that anyone can open. When you're developing a website or API, it usually only answers at an address like `http://localhost:3000`, which only works on your computer. ngrok creates a tunnel from its servers to that port and gives you an HTTPS address that forwards to it. Use it to show work in progress to someone, to open your site on your phone, or to let Stripe, GitHub or Slack send webhooks to code running on your laptop.

ngrok needs a free account. This template installs ngrok, saves your account's authtoken so it's ready to use, and tells you the exact command for the port your app runs on.

### Before you apply

Sign up at [ngrok.com](https://ngrok.com) and copy your authtoken from [the dashboard](https://dashboard.ngrok.com/get-started/your-authtoken). The authtoken is a long secret that ties the ngrok on your computer to your account, so treat it like a password. The template will ask you for it and will only store it on this computer.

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

When it's done, start your app, then in a second terminal run `ngrok http 3000` (or your port) and open the `https://` address it prints. While the tunnel is up, `http://localhost:4040` lists every request that came through, which helps a lot when debugging a webhook that isn't behaving as you expect. Ctrl-C shuts it down.

While the tunnel is running, anyone with the link can access your app, so don't leave it open in front of anything with real data.

### Uninstalling

Running `codify uninstall @codify/ngrok` takes the authtoken out of `ngrok.yml` and removes ngrok. On macOS it removes the Homebrew cask (with `--zap`, which can delete ngrok's settings folder too). On Linux it removes `/usr/local/bin/ngrok`. Your ngrok account and its authtoken stay valid. Reset the token on the ngrok dashboard if you want it to stop working.
