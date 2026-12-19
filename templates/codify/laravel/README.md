PHP is the language behind WordPress and a large part of the web. Laravel is the most popular PHP framework: it gives you routing, a database layer, logins, queues and a command line tool called Artisan, so you can build a web app without wiring those pieces yourself. Composer is PHP's package manager. Every Laravel app uses it to download its libraries.

This template installs PHP, Composer and the Laravel installer, then sets up a database for your apps. It asks which database you want, whether to install Node.js for Laravel's frontend, and about the usual extras: Git and GitHub, a code editor, an AI coding agent, a browser and shell aliases.

### What it does

1. **Installs PHP** with the extensions Laravel needs (mbstring, XML, cURL, zip, intl, bcmath) and the SQLite, MySQL and PostgreSQL drivers. On a Mac it comes from Homebrew, on Ubuntu or Debian from apt:
   ```bash
   brew install php
   sudo apt-get install php-cli php-mbstring php-xml php-curl php-zip php-intl php-bcmath php-sqlite3 php-mysql php-pgsql
   ```
   You get the PHP version your system ships. On Ubuntu 22.04 that's PHP 8.1, which is too old for current Laravel, so use Ubuntu 24.04 or newer.

2. **Installs Composer** the same way (`brew install composer` or `sudo apt-get install composer`).

3. **Puts Composer's global tools on your PATH.** Tools installed with `composer global require` land in a folder of their own, `~/.composer/vendor/bin` on a Mac and usually `~/.config/composer/vendor/bin` on Linux (`~` is your home folder). Your terminal doesn't look there by default, which is why `laravel` often isn't found after installing it. This line goes at the end of your `.zshrc` or `.bashrc`:
   ```bash
   export PATH="$PATH:$HOME/.composer/vendor/bin"
   ```

4. **Installs the Laravel installer**, the `laravel` command that creates new apps:
   ```bash
   composer global require laravel/installer
   ```

5. **Installs Node.js** (if you kept the recommended answer). Laravel's starter kits for React, Vue and Livewire build their CSS and JavaScript with Vite, which runs on Node.js. The template installs nvm and keeps the Node.js you already have in it. If nvm has none yet, it installs the newest LTS (long-term support) release and makes it the default:
   ```bash
   nvm install --lts             # only when nvm has no Node.js yet
   nvm alias default <version>   # only when no default is set
   ```

6. **Starts a database** if you picked MySQL or PostgreSQL. It runs in a Docker container through the [Local databases in Docker](https://codifycli.com/templates/codify/dev-databases) template, which asks you for the admin password. On a Mac this installs Docker Desktop, about a 1 GB download. With SQLite (the default) there's nothing to start: each app keeps its data in `database/database.sqlite`.

7. **Sets up the extras you asked for.** [Git + GitHub setup](https://codifycli.com/templates/codify/github) sets your name and email and connects your computer to GitHub. VS Code and Cursor get the Intelephense extension for PHP autocomplete and Blade syntax highlighting. PhpStorm, Claude Code, Codex and the browser are installed as they are. The aliases are `art` (php artisan), `aserve`, `amig`, `atink` and `cdev` (composer run dev).

After the apply, open a new terminal and make an app:
```bash
laravel new my-app && cd my-app
composer run dev
```
Then open http://localhost:8000.

### Uninstalling

`codify uninstall @codify/laravel` removes the PATH line, Composer and PHP, and nvm with Node.js if you installed them. Composer's global folder (with the Laravel installer in it) stays, and so do the apps you made. The database containers are removed by the included databases template, so export anything you want to keep first.
