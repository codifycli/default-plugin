Ruby on Rails is a framework for building web apps in the Ruby language. It includes most things a web app needs, and `rails new` generates an app that already runs from an empty folder.

The fiddly part is getting Ruby itself right. Macs ship with an old copy of Ruby that belongs to the system, and you shouldn't install anything into it. So people use a version manager such as rbenv, which installs its own Ruby in your home folder, and lets you pick a version per project.

This template installs rbenv, a new-enough Ruby for Rails, and Rails. It asks you which database your apps use (SQLite or PostgreSQL), and offers Git and GitHub, a code editor, an AI coding agent, a web browser and a few shell aliases.

### What it does

1. **Install rbenv.** On a Mac it comes from Homebrew with ruby-build, the plugin that builds Ruby. On Linux, Codify installs `git`, `curl` and `build-essential` with apt, clones rbenv and ruby-build into `~/.rbenv` (`~` is your home folder) and installs the libraries Ruby needs to compile. Either way this line goes into `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens:
   ```bash
   brew install rbenv ruby-build   # macOS
   eval "$(rbenv init -)"
   ```

2. **Build Ruby** unless rbenv already has Ruby 3.2 or newer, which Rails 8 needs. If it does, Codify keeps that Ruby and only changes the default when your current default is older than 3.2. Otherwise it builds the newest Ruby and makes it the one your terminal uses, which takes several minutes. Later applies keep your Ruby and don't upgrade it when a new release comes out.
   ```bash
   rbenv versions            # the Rubies rbenv already has
   rbenv install -l          # shows the newest releases
   rbenv install <version>   # only when none of them is 3.2 or newer
   rbenv global <version>    # only when your default is older than 3.2
   ```

3. **Rails** goes into that Ruby next.
   ```bash
   rbenv exec gem install rails --no-document
   ```

4. **PostgreSQL in Docker** starts if you picked it. Docker runs programs in sealed-off containers, so the database doesn't clutter the rest of your computer. The [Local databases in Docker](https://codifycli.com/templates/codify/dev-databases) template installs Docker, asks for a password and starts PostgreSQL so only this computer can reach it. With SQLite there's nothing to install: each app keeps its data in a file.

5. **Git and GitHub** are set up if you said yes, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email, adds an SSH key to your GitHub account and can download one of your apps with its gems installed.

6. **Your code editor** is installed, if you picked one. VS Code and Cursor get Shopify's Ruby LSP extension (autocomplete, jump to definition, formatting) and format Ruby files when you save. RubyMine is installed with its defaults and needs a license for commercial use after the trial.
   ```bash
   code --install-extension Shopify.ruby-lsp
   ```
   ```json
   "[ruby]": {
     "editor.defaultFormatter": "Shopify.ruby-lsp",
     "editor.formatOnSave": true
   }
   ```

7. **Claude Code** is installed, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

8. **Chrome, Firefox or Brave** gets installed if you picked a browser.

9. **Shell aliases** are added if you said yes:
   ```bash
   alias be='bundle exec'
   alias rserve='bin/rails server'
   alias rcon='bin/rails console'
   alias rmig='bin/rails db:migrate'
   alias rtest='bin/rails test'
   ```

Now try `rails new blog && cd blog && bin/rails server` in a new terminal, and go to http://localhost:3000.

### Uninstalling

`codify uninstall @codify/rails` lets you choose which Ruby versions and gems to remove, or whether to remove rbenv itself. Removing rbenv deletes `~/.rbenv` and all Rubies. Anything else you said yes to is removed as well: the editor, AI agent, browser, aliases and the Git and GitHub setup. If you chose PostgreSQL, Docker is removed, along with all containers and their data, so back up your database first. Any apps you created are left untouched.
