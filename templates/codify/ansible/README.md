Ansible lets you describe how your servers should be set up (which packages, which users, which config files) in plain YAML files called playbooks, then makes every server match with one command. It logs in over SSH, so there's nothing to install on the servers themselves. The list of servers lives in an inventory file, grouped by what they do.

Installing Ansible is where people often get stuck. It's a Python program, and newer versions of Ubuntu, Debian and Fedora refuse `pip install` outside a virtual environment. This template installs it with pipx, which gives Ansible a Python environment of its own, and sets up a small project whose playbook runs on your own computer, so you can see Ansible work before you point it at a server. It asks where the project goes, whether you want ansible-lint and an SSH key, and offers VS Code and an AI coding agent.

### What it does

1. **Installs pipx and Ansible.** pipx comes from Homebrew on macOS and from your package manager on Linux, and its bin folder (`~/.local/bin`, where `~` is your home folder) is added to your `PATH` in `~/.zshrc` or `~/.bashrc`. Ansible is installed with its `ansible-core` commands (`ansible-playbook`, `ansible-galaxy`) and argcomplete for tab completion, plus ansible-lint if you kept it:
   ```bash
   pipx install --include-deps ansible
   pipx inject ansible argcomplete
   pipx install ansible-lint
   ```

2. **Creates an SSH key** if you asked for one. `~/.ssh/id_ed25519` is the private half that stays on your computer, `~/.ssh/id_ed25519.pub` the public half you put on servers. An existing key with that name is kept.
   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N ""
   ```

3. **Writes a starter project** in the folder you picked (`~/ansible` by default). Files that already exist are left as they are.

   `ansible.cfg` tells Ansible where the inventory is, so you don't need `-i` every time:
   ```ini
   [defaults]
   inventory = inventory.ini
   ```

   `inventory.ini` lists this computer, with a commented example for a real server:
   ```ini
   [local]
   localhost ansible_connection=local

   # [web]
   # web1.example.com ansible_user=ubuntu
   ```

   `site.yml` is a playbook that prints the name and operating system of every machine it runs on:
   ```yaml
   ---
   - name: Say hello
     hosts: all
     tasks:
       - name: Show the name of the machine
         ansible.builtin.debug:
           var: ansible_facts.hostname
       - name: Show its operating system
         ansible.builtin.debug:
           var: ansible_facts.distribution
   ```

4. **Installs VS Code** with Red Hat's Ansible extension (`redhat.ansible`) if you picked it. It completes module names and checks playbooks as you type.

5. **Installs Claude Code or Codex** if you picked one.

Afterwards, open a new terminal and run `cd ~/ansible && ansible-playbook site.yml`. To manage a server, copy your key to it once with `ssh-copy-id ubuntu@web1.example.com`, add it to `inventory.ini` and check the connection with `ansible all -m ping`.

### Uninstalling

`codify uninstall @codify/ansible` uninstalls Ansible and ansible-lint, then pipx, and removes VS Code or the AI agent if the template installed them. It also deletes the three starter files and the SSH key `~/.ssh/id_ed25519`, so copy anything you want to keep first: a server that only knows that key won't let you in without it. The `~/.local/bin` line stays on your `PATH`, since other tools install there too.
