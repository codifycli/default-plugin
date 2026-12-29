Git records a name and email with every commit, but it never checks them. Anyone could make a commit that looks like it's from you. With signing, your computer adds a signature using a private key that only you have, and GitHub checks that signature against the matching public key on your account. If it matches, the commit gets a green **Verified** badge, and some projects require signed commits.

Git can sign commits and tags with the same kind of SSH key you may already use for pushing to GitHub. This template makes sure you have an SSH key, configures Git to sign commits and tags with that key, and adds it to your GitHub account as a signing key. You'll be asked for your name, your GitHub email, and a name for the key on GitHub.

### What it does

1. **Creates an SSH key** in `~/.ssh` (`~` is your home folder) if you don't have one yet. `id_ed25519` is the private half and never leaves your computer, `id_ed25519.pub` is the public half that goes to GitHub. If `~/.ssh/id_ed25519` already exists, it's used as it is.
   ```bash
   ssh-keygen -t ed25519 -C "ada@example.com" -f ~/.ssh/id_ed25519 -N ""
   ```

2. **Sets your name and email** for every repository on this computer. GitHub only marks a commit Verified when its email is one of the verified emails on your account.
   ```bash
   git config --global user.name "Ada Lovelace"
   git config --global user.email "ada@example.com"
   ```

3. **Turns on signing** with the SSH key, for commits and tags. Git installs first if it's missing (it needs version 2.34 or newer for SSH signing).
   ```bash
   git config --global gpg.format ssh
   git config --global user.signingkey ~/.ssh/id_ed25519.pub
   git config --global commit.gpgsign true
   git config --global tag.gpgsign true
   ```

4. **Installs the GitHub CLI and logs it in** with permission to manage signing keys. A browser window opens with a one time code. If `gh` is already logged in, you only approve the extra permission.
   ```bash
   gh auth login --web
   gh auth refresh --scopes admin:ssh_signing_key
   ```

5. **Adds the public key to GitHub as a signing key**, with the name you picked. It shows up under **Settings › SSH and GPG keys › Signing keys**. Skipped if GitHub already has it there.
   ```bash
   gh ssh-key add ~/.ssh/id_ed25519.pub --type signing --title "Work laptop"
   ```

Then commit and push as usual and look for the badge on GitHub.

### Before you apply

If your `~/.ssh/id_ed25519` has a passphrase, Git asks for it on every commit unless the key is loaded in your SSH agent. A key created by this template has no passphrase.

### Uninstalling

Running `codify uninstall @codify/signed-commits` removes the signing key from your GitHub account, logs out and uninstalls the GitHub CLI, and unsets your Git name, email and signing settings (on Linux it also uninstalls Git). It also **deletes `~/.ssh/id_ed25519`**, even if you had that key before applying the template, so if you use it to push to GitHub or log in to servers, copy it somewhere safe first. Commits you already signed stay signed.
