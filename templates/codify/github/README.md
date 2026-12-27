GitHub is a website where people store their code and collaborate. Git is the program on your computer that tracks changes to your code and sends them to GitHub. To download or upload code from GitHub, your computer needs to prove to GitHub that you are you, and GitHub no longer accepts your account password for this.

An SSH key is a two-part solution. The public key is like a lock that you hand to GitHub. It's okay for other people to see it. The private key is the only key that can open that lock. It's kept on your computer and you never share it. When you connect to GitHub, your computer proves that it has the private key, and GitHub lets you in.

This template installs Git, generates an SSH key and adds it to your GitHub account. It asks for your name and email and can download one of your projects.

### What it does

1. **Sets up Git** with your name and email, which are saved on every change (commit) you make. This part comes from [Git setup](https://codifycli.com/templates/codify/git), which installs Git first if it's missing.
   ```bash
   git config --global user.name "Ada Lovelace"
   git config --global user.email "ada@example.com"
   ```
   If you say yes to the aliases question, you also get shortcuts like `gs` for `git status` and `gp` for `git push`.

2. **Logs you in to GitHub** with the GitHub CLI (`gh`), GitHub's own command line tool. Codify installs it and opens your browser with a one-time code to approve. The login also asks for permission to add SSH keys to your account, so step 6 can do that for you.
   ```bash
   gh auth login --web --git-protocol ssh --scopes admin:public_key
   ```

3. **Creates the key** in `~/.ssh` (`~` is your home folder). `id_ed25519` is private, `id_ed25519.pub` is public, and your email is added as a label. An existing key with that name is kept.
   ```bash
   ssh-keygen -t ed25519 -C "ada@example.com" -f ~/.ssh/id_ed25519 -N ""
   ```

4. **Tells SSH to use it for GitHub** by adding this to `~/.ssh/config`. The rest of the file is left alone.
   ```
   Host github.com
     IgnoreUnknown UseKeychain
     AddKeysToAgent yes
     UseKeychain yes
     IdentityFile ~/.ssh/id_ed25519
   ```

5. **Loads the key** into the SSH agent, the background program that hands it to GitHub. On a Mac that's `ssh-add --apple-use-keychain ~/.ssh/id_ed25519`. On Linux, Codify adds these two lines to `~/.bashrc` or `~/.zshrc` so it happens in every new terminal:
   ```bash
   eval "$(ssh-agent -s)" >/dev/null
   ssh-add ~/.ssh/id_ed25519 >/dev/null 2>&1
   ```

6. **Adds the public key to your GitHub account** with the title "Codify". You'll find it under **Settings › SSH and GPG keys**. Skipped if GitHub already has it.
   ```bash
   gh ssh-key add ~/.ssh/id_ed25519.pub --title Codify
   ```

7. **Downloads your project** if you asked for one. Codify clones the repository into the folder you picked and installs its dependencies with the project's own package manager (`npm install`, `uv sync` and so on).
   ```bash
   git clone git@github.com:you/my-project.git ~/projects/my-project
   ```

### Uninstalling

`codify uninstall @codify/github` removes the key from your GitHub account and your computer, logs out and removes the GitHub CLI, clears your Git name and email, and renames `~/.ssh/config` to `~/.ssh/config_deleted_by_codify`. It never deletes a downloaded project.
