# flyctl

[Fly.io](https://fly.io) is a hosting service that runs your app as small virtual machines in data centers around the world, so it answers from a server close to each user. You give it a Dockerfile, or let it write one for frameworks it knows (Node.js, Rails, Django, Phoenix, Laravel and more), and it builds and starts the app for you. People use it for backends, APIs and full stack apps that need a real server, where a static host like [vercel](https://codifycli.com/resources/vercel) or [netlify](https://codifycli.com/resources/netlify) doesn't fit.

flyctl is Fly.io's command line tool: you create, deploy, scale and watch apps with it, and it also sets up Postgres databases, volumes and secrets. It installs two commands, `flyctl` and the shorter `fly`. This resource installs it.

## How it works

```json
[
  { "type": "node", "version": "lts" },
  { "type": "flyctl" }
]
```

On macOS Codify installs the `flyctl` formula with Homebrew. Fly.io has no apt or dnf packages, so on Linux Codify runs Fly.io's install script. It puts `flyctl` and the `fly` link in `~/.fly/bin` (`$FLYCTL_INSTALL/bin` when that's set), and Codify adds the folder to PATH in your shell startup file:

```bash
curl -L https://fly.io/install.sh | sh -s -- --non-interactive
echo 'export PATH="$PATH:$HOME/.fly/bin"' >> ~/.zshrc
```

Open a new terminal afterwards so `fly` is found. Then log in and deploy from your project folder:

```bash
fly auth login    # opens fly.io in the browser
fly launch        # detects the framework, writes fly.toml and deploys
fly deploy        # deploys again after a change
```

Logging in is left to you, since it happens in the browser. `fly auth signup` creates an account. Fly.io charges for the machines, volumes and traffic your apps use: see [fly.io/pricing](https://fly.io/pricing).

## Destroying

Destroying uninstalls the Homebrew formula (macOS) or deletes `~/.fly/bin` and its PATH line (Linux). The rest of `~/.fly` stays, with your login in `config.yml`. Apps you deployed keep running on Fly.io, and keep costing money: remove one with `fly apps destroy <name>` first if you're done with it.

## Notes

- `fly deploy` builds the image on Fly.io's builders, so Docker isn't needed. Add [docker](https://codifycli.com/resources/docker) if you want to build locally with `fly deploy --local-only`.
- The [fly-io template](https://codifycli.com/templates/codify/fly-io) installs a language, flyctl and an editor for a first deploy.
