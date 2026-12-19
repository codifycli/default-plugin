Kubernetes runs apps in containers across a group of servers (a cluster). It restarts what crashes, spreads the load and rolls out new versions. SREs (site reliability engineers) are the people who keep those clusters running, and most of that work happens in a terminal.

This template installs the command line tools for that job: kubectl to talk to a cluster, Helm to install packaged apps on it, k9s to watch it, plus Git, Docker, Terraform and the AWS CLI. It asks one question: whether to set up Git and GitHub too.

### What it does

1. **Installs the command line tools.** On a Mac that's Homebrew, which Codify installs first if it's missing. On Debian or Ubuntu, Codify uses apt for the everyday tools and snap for kubectl, Helm and k9s, since kubectl isn't in Debian's or Ubuntu's own package lists. On other Linux distributions Codify skips this step and says so before the apply, so you install these yourself.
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

2. **Sets up Git and GitHub** if you said yes. The [Git + GitHub setup](https://codifycli.com/templates/codify/github) template asks for your name and email, logs in the GitHub CLI in your browser, creates an SSH key at `~/.ssh/id_ed25519` (`~` is your home folder) and adds it to your GitHub account.

3. **Installs Docker.** On a Mac that's Docker Desktop, installed from Docker's disk image with its license accepted for you (free for personal use, education and small businesses, larger companies need a paid plan). On Linux, Codify adds Docker's package repository, installs Docker Engine and starts it, and adds you to the `docker` group so you can run `docker` without `sudo`. Anyone in that group can control Docker, which is as good as admin rights on the machine.
   ```bash
   sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo usermod -aG docker $USER
   ```

4. **Installs Terraform**, the latest release, by downloading it from HashiCorp and moving the `terraform` program into `/usr/local/bin`.

5. **Installs the AWS CLI** (version 2), with Homebrew on Apple silicon Macs and Amazon's own installer elsewhere.

Once it's done, sign in to your AWS account with `aws configure` (with an access key) or `aws configure sso` (if your company uses the AWS access portal). `aws eks update-kubeconfig --name <cluster>` then adds an EKS cluster to kubectl.

### Uninstalling

`codify uninstall @codify/kubernetes-sre` asks which Homebrew, apt and snap packages to remove. It uninstalls Docker (every image, container and volume goes with it), Terraform and the AWS CLI. If you set up Git and GitHub, it also undoes that: it removes the SSH key from your GitHub account and deletes `~/.ssh/id_ed25519`, so back the key up first if you use it anywhere else. Your AWS credentials in `~/.aws`, your kubeconfig (`~/.kube`) and Helm settings stay.
