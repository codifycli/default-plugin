Most projects keep their settings in environment variables: a database address, an API key, the port to run on. Usually those live in a `.env` file that you have to remember to load, and the variables of one project stay in your terminal when you move on to the next.

direnv takes care of this. It watches which folder you're in: when you `cd` into a project it loads the project's `.envrc` (or `.env`) file, and when you leave it unloads it again.

This template installs direnv and sets it up so plain `.env` files work too. It asks where you keep your projects and whether direnv may load files in that folder without asking first.

### What it does

1. **Installs direnv** with Homebrew on macOS, or with apt or dnf on Linux.
   ```bash
   brew install direnv
   ```

2. **Hooks it into your shell.** Without this line direnv is installed but never loads anything, the step people most often miss. Codify adds it to the end of `~/.zshrc` or `~/.bashrc` (`~` is your home folder), unless a hook is already there.
   ```bash
   eval "$(direnv hook zsh)"
   ```

3. **Turns on `.env` loading and, if you said yes, trusts your projects folder** in `~/.config/direnv/direnv.toml`. Normally direnv refuses to run a new or changed `.envrc` until you run `direnv allow` in that folder, which stops a repository you just cloned from running commands in your shell. Folders listed under `prefix` skip that check, so only trust a folder that holds your own code. With the default answers the file gets:
   ```toml
   [global]
   load_dotenv = true

   [whitelist]
   prefix = ["/Users/ada/projects"]
   ```

Open a new terminal after the apply. Then put `export HELLO=world` in an `.envrc` in one of your projects, `cd` into it and run `echo $HELLO`.

### Uninstalling

`codify uninstall @codify/project-env-vars` removes the hook line from your startup files and uninstalls direnv. `direnv.toml` and the list of folders you approved with `direnv allow` stay, so a reinstall picks up where you left off. Your `.env` and `.envrc` files are never touched.
