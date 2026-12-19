Ruby on Rails is a framework for building web apps in the Ruby language. It comes with most of what a web app needs, and `rails new` turns an empty folder into an app that already runs.

Getting Ruby itself right is the fiddly part. A Mac comes with an old copy of Ruby that belongs to the system, and you shouldn't install anything into it. So people use a version manager such as rbenv, which installs its own Ruby in your home folder and lets each project pick a version.

This template installs rbenv, a Ruby that's new enough for Rails, and Rails itself. It asks which database your apps use (SQLite or PostgreSQL), and offers Git and GitHub, a code editor, an AI coding agent, a web browser and a few shell aliases.

### What it does

1. **Installs rbenv.** On a Mac it comes from Homebrew with ruby-build, the plugin that builds Ruby. On Linux, Codify installs `git`, `curl` and `build-essential` with apt, clones rbenv and ruby-build into `~/.rbenv` (`~` is your home folder) and installs the libraries Ruby needs to compile. Either way this line goes into `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens:
   ```bash
   brew install rbenv ruby-build   # macOS
   eval "$(rbenv init -)"
   ```

2. **Builds Ruby** unless rbenv already has Ruby 3.2 or newer, which Rails 8 needs. If it does, Codify keeps that Ruby and only changes the default when your current default is older than 3.2. Otherwise it builds the newest Ruby and makes it the one your terminal uses, which takes several minutes. Later applies keep your Ruby and don't upgrade it when a new release comes out.
   ```bash
   rbenv versions            # the Rubies rbenv already has
   rbenv install -l          # shows the newest releases
   rbenv install <version>   # only when none of them is 3.2 or newer
   rbenv global <version>    # only when your default is older than 3.2
   ```

3. **Installs Rails** into that Ruby.
   ```bash
   rbenv exec gem install rails --no-document
   ```

4. **Starts PostgreSQL in Docker** if you picked it. Docker runs programs in sealed-off containers, so the database doesn't clutter the rest of your computer. The [Local databases in Docker](https://codifycli.com/templates/codify/dev-databases) template installs Docker, asks for a password and starts PostgreSQL so only this computer can reach it. With SQLite there's nothing to install: each app keeps its data in a file.

5. **Sets up Git and GitHub** if you said yes, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email, adds an SSH key to your GitHub account and can download one of your apps with its gems installed.

6. **Installs your code editor**, if you picked one. VS Code and Cursor get Shopify's Ruby LSP extension (autocomplete, jump to definition, formatting) and format Ruby files when you save. RubyMine is installed with its defaults and needs a license for commercial use after the trial.
   ```bash
   code --install-extension Shopify.ruby-lsp
   ```
   ```json
   "[ruby]": {
     "editor.defaultFormatter": "Shopify.ruby-lsp",
     "editor.formatOnSave": true
   }
   ```

7. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

8. **Installs Chrome, Firefox or Brave** if you picked a browser.

9. **Adds shell aliases** if you said yes:
   ```bash
   alias be='bundle exec'
   alias rserve='bin/rails server'
   alias rcon='bin/rails console'
   alias rmig='bin/rails db:migrate'
   alias rtest='bin/rails test'
   ```

Once it's done, open a new terminal and try `rails new blog && cd blog && bin/rails server`, then visit http://localhost:3000.

### Uninstalling

`codify uninstall @codify/rails` asks which Ruby versions and gems to remove, or whether to remove rbenv itself. Removing rbenv deletes `~/.rbenv` and every Ruby in it. Whatever else you said yes to goes too: the editor, AI agent, browser, aliases and the Git and GitHub setup. If you picked PostgreSQL, Docker is uninstalled, and every container and its data goes with it, so back up your database first. Apps you created stay where they are.
