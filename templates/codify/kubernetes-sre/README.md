Kubernetes runs apps in containers across a group of servers (a cluster). It restarts what crashes, spreads the load and rolls out new versions. SREs (site reliability engineers) are the people who keep those clusters running, and they spend most of their time in a terminal.

This template installs the command line tools for working with a cluster: kubectl to talk to a cluster, Helm to install packaged apps on it, k9s to watch it, plus Git, Docker, Terraform and the AWS CLI. It asks one question: whether to also set up Git and GitHub.

### What it does

1. **Install the command line tools.** On a Mac that's Homebrew, which Codify installs first if it's missing. On Debian or Ubuntu, Codify uses apt for the everyday tools and snap for kubectl, Helm and k9s, since kubectl isn't in Debian's or Ubuntu's own package lists. On other Linux distributions Codify skips this step and says so before the apply, so you install these yourself.
   ```bash
   brew install git kubectl helm k9s jq htop watch wget gnupg   # Mac
   ```
   ```bash
   sudo apt-get update
   sudo apt-get install -y git jq htop wget gnupg procps
   sudo snap install kubectl --classic
   sudo snap install helm --classic
   sudo snap install k9s --classic
   ```
   Besides the Kubernetes tools, that's `jq` (reads JSON), `htop` (shows running programs), `watch` (reruns a command every few seconds), `wget` (downloads files) and `gnupg` (encryption and signing).

2. **Set up Git and GitHub** if you said yes. The [Git + GitHub setup](https://codifycli.com/templates/codify/github) template asks for your name and email, logs in the GitHub CLI in your browser, creates an SSH key at `~/.ssh/id_ed25519` (`~` is your home folder) and adds it to your GitHub account.

3. **Docker comes next.** On a Mac that's Docker Desktop, installed from Docker's disk image with its license accepted for you (free for personal use, education and small businesses, larger companies need a paid plan). On Linux, Codify adds Docker's package repository, installs Docker Engine and starts it, and adds you to the `docker` group so you can run `docker` without `sudo`. Anyone in that group can control Docker, which is as good as admin rights on the machine.
   ```bash
   sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo usermod -aG docker $USER
   ```

4. **Terraform** is the latest release, downloaded from HashiCorp, with the `terraform` program moved into `/usr/local/bin`.

5. **The AWS CLI** (version 2) goes in with Homebrew on Apple silicon Macs and with Amazon's own installer elsewhere.

After that, `aws configure` (using an access key) or `aws configure sso` (if your company uses the AWS access portal) lets you sign in to your AWS account, and `aws eks update-kubeconfig --name <cluster>` adds an EKS cluster to kubectl.

### Uninstalling

`codify uninstall @codify/kubernetes-sre` asks which Homebrew, apt and snap packages to remove. It removes Docker (including all images, containers and volumes), Terraform and the AWS CLI. If you set up Git and GitHub, it removes the SSH key from your GitHub account and deletes `~/.ssh/id_ed25519`. Back up the SSH key first if you use it elsewhere. Your AWS credentials in `~/.aws`, kubeconfig (`~/.kube`) and Helm settings are not removed.
