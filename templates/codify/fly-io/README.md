Put your web app, API or backend online with Fly.io. This template installs `fly`, Fly.io's command line tool, plus the language your app is written in, so you can run `fly launch` in your project folder to build the app and start it on Fly.io's servers.

Fly.io runs your apps in small virtual machines in the regions you choose and gives each one an address like `https://my-app.fly.dev`. It's a good fit for apps that need a real server (a Node.js or Python backend, a database, background jobs) rather than static pages. It isn't free: you pay for the machines, storage and databases your apps use. The template asks what language your app uses, and whether to add a code editor and an AI coding agent.

### What it does

1. **Installs your language.** Uses the Node.js, Python or Go you already have, or installs Node.js LTS with nvm, Python with uv or Go with goenv. Skipped if you pick None, for example when your app already has a Dockerfile.

2. **Installs flyctl.** It comes with Homebrew on macOS. On Linux, Fly.io's install script puts `flyctl` and the shorter `fly` command in `~/.fly/bin` (`~` is your home folder), and Codify adds that folder to your PATH in `~/.zshrc` or `~/.bashrc`:
   ```bash
   brew install flyctl                                       # macOS
   curl -L https://fly.io/install.sh | sh -s -- --non-interactive   # Linux
   echo 'export PATH="$PATH:$HOME/.fly/bin"' >> ~/.bashrc
   ```
   Like most Linux install instructions, this downloads a script and runs it. You can open the address above to read it first.

3. **Installs VS Code or Cursor** with the Even Better TOML extension, if you chose an editor. Fly.io keeps an app's settings in `fly.toml`, and the extension highlights and checks it.

4. **Installs Claude Code or Codex**, if you chose an agent.

### After you apply

In a new terminal, sign up or log in. Both open fly.io in your browser:

```bash
fly auth signup   # or: fly auth login
```

Then go to your app's folder and launch it:

```bash
fly launch
```

`fly launch` scans your code to work out the framework (Express, Next.js, Django, Rails, Phoenix, Laravel and others), writes a `Dockerfile` if you don't have one and a `fly.toml` with the settings, and asks before it deploys. The image is built on Fly.io's builders, so you don't need Docker on your computer. After a change, `fly deploy` ships the new version, `fly logs` shows what your app prints and `fly status` shows its machines.

### Uninstalling

`codify uninstall @codify/fly-io` uninstalls flyctl and the other tools the template installed for you. Your apps keep running on Fly.io, and keep being billed, until you remove them: `fly apps list` shows them and `fly apps destroy <name>` removes each one. Do that before you uninstall. The `~/.fly` folder, which holds your login, is kept.
