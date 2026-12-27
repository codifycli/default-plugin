With Ansible, you describe how you want your servers set up (which packages, which users, which config files) in YAML files called playbooks, and it makes them match with one command. It connects over SSH, so you don't need to install anything on the servers. You tell it which servers to manage in an inventory file, grouped by role.

Ansible is a Python program, and newer versions of Ubuntu, Debian and Fedora won't let you `pip install` it outside a virtual environment, which trips people up. This template uses pipx to install Ansible into its own Python environment, and creates a small project with a playbook that runs on your own computer so you can see Ansible working before you use it to configure a server. It asks you where to create the project, if you want an SSH key and ansible-lint, and offers to set up VS Code and an AI coding agent.

### What it does

1. **Install pipx and Ansible.** pipx comes from Homebrew on macOS and from your package manager on Linux, and its bin folder (`~/.local/bin`, where `~` is your home folder) is added to your `PATH` in `~/.zshrc` or `~/.bashrc`. Ansible is installed with its `ansible-core` commands (`ansible-playbook`, `ansible-galaxy`) and argcomplete for tab completion, plus ansible-lint if you kept it:
   ```bash
   pipx install --include-deps ansible
   pipx inject ansible argcomplete
   pipx install ansible-lint
   ```

2. **Create an SSH key** if you asked for one. `~/.ssh/id_ed25519` is the private half that stays on your computer, and `~/.ssh/id_ed25519.pub` is the public half you put on servers. An existing key with that name is kept.
   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N ""
   ```

3. **Write a starter project** in the folder you picked (`~/ansible` by default). Files that already exist are left as they are.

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

4. **Add VS Code** with Red Hat's Ansible extension (`redhat.ansible`) if you picked it. It completes module names and checks playbooks as you type.

5. **Set up Claude Code or Codex** if you picked one.

Then, in a new terminal, run `cd ~/ansible && ansible-playbook site.yml`. To manage a server, copy your key with `ssh-copy-id ubuntu@web1.example.com`, add it to `inventory.ini` and test with `ansible all -m ping`.

### Uninstalling

`codify uninstall @codify/ansible` removes Ansible and ansible-lint, then pipx, and VS Code or the AI agent if the template installed them. It also removes the three starter files and the SSH key `~/.ssh/id_ed25519`, so back up anything you want to keep: if a server only knows that key, you won't be able to log in without it. The `~/.local/bin` line is left on your `PATH` because other tools install there too.
