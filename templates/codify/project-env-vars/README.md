Most projects use environment variables to configure settings: an API key, a database address, a port to run on. Typically, these are stored in a `.env` file, which you need to remember to load. When you switch to another project, the environment variables for the previous project are still there.

This is what direnv does. It keeps track of which folder you're in and loads the project's `.envrc` (or `.env`) file when you `cd` into it, and unloads it when you leave.

This template installs direnv and configures it to support plain `.env` files. It asks where you keep your projects and if direnv is allowed to load files in that folder without asking.

### What it does

1. **Install direnv** with Homebrew on macOS, or with apt or dnf on Linux.
   ```bash
   brew install direnv
   ```

2. **Hook it into your shell.** Without this line direnv is installed but never loads anything, and it is the step people most often miss. Codify adds it to the end of `~/.zshrc` or `~/.bashrc` (`~` is your home folder), unless a hook is already there.
   ```bash
   eval "$(direnv hook zsh)"
   ```

3. **Turn on `.env` loading and, if you said yes, trust your projects folder** in `~/.config/direnv/direnv.toml`. Normally direnv refuses to run a new or changed `.envrc` until you run `direnv allow` in that folder, which stops a repository you just cloned from running commands in your shell. Folders listed under `prefix` skip that check, so only trust a folder that holds your own code. With the default answers the file gets:
   ```toml
   [global]
   load_dotenv = true

   [whitelist]
   prefix = ["/Users/ada/projects"]
   ```

After the apply, open a new terminal. Add `export HELLO=world` to an `.envrc` in one of your projects, `cd` into it and run `echo $HELLO`.

### Uninstalling

Run `codify uninstall @codify/project-env-vars` to remove the hook line from your startup files and uninstall direnv. It keeps the `direnv.toml` and the folders you approved with `direnv allow`, so reinstalling resumes where you left off. It never touches your `.env` or `.envrc` files.
