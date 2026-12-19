AWS (Amazon Web Services) rents out servers, databases, storage and a few hundred other services. You can click them together in the AWS console, but most teams describe them in files instead, so the setup can be reviewed and kept in Git.

Terraform is the most common tool for that: you write down the resources you want and `terraform apply` creates or changes them to match. The AWS CLI lets you run AWS commands from your terminal, and Terraform uses the credentials you set up with it. Docker runs programs in sealed-off containers, which is how most apps get built and tested before they go to AWS.

This template installs Docker, Terraform and the AWS CLI. It doesn't ask any questions.

### What it does

1. **Installs Docker.** On a Mac that's Docker Desktop, downloaded from Docker and installed with its license accepted for you. Docker Desktop is free for personal use, education and small businesses. Larger companies need a paid plan.
   ```bash
   curl -o Docker.dmg https://desktop.docker.com/mac/main/arm64/Docker.dmg   # amd64 on Intel Macs
   hdiutil attach Docker.dmg
   sudo /Volumes/Docker/Docker.app/Contents/MacOS/install --accept-license --user $USER
   ```
   On Linux, Codify adds [Docker's package repository](https://docs.docker.com/engine/install/), installs Docker Engine and starts it. It also adds you to the `docker` group so you can run `docker` without `sudo`. Anyone in that group can control Docker, which is as good as admin rights on the machine.
   ```bash
   sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo systemctl enable --now docker
   sudo usermod -aG docker $USER
   ```

2. **Installs Terraform**, the latest release, from HashiCorp's download site. Codify downloads the zip for your system and CPU and moves the `terraform` program into `/usr/local/bin`, which needs your password.
   ```bash
   curl -o terraform.zip https://releases.hashicorp.com/terraform/<version>/terraform_<version>_darwin_arm64.zip
   unzip terraform.zip
   sudo mv terraform /usr/local/bin
   ```

3. **Installs the AWS CLI** (version 2). On a Mac with Apple silicon and Homebrew it's `brew install awscli`, and other Macs get Amazon's `.pkg` from https://awscli.amazonaws.com/AWSCLIV2.pkg. On Linux, Codify downloads Amazon's installer for your CPU and runs it.
   ```bash
   curl -o awscliv2.zip https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip   # aarch64 on ARM
   unzip -q awscliv2.zip
   sudo ./aws/install
   ```

Once it's done, sign in to your AWS account with `aws configure` (with an access key) or `aws configure sso` (if your company uses the AWS access portal). Terraform picks up the same credentials.

### Uninstalling

`codify uninstall @codify/aws-infrastructure` uninstalls the AWS CLI, Terraform and Docker. Uninstalling Docker deletes every image, container and volume, so save any data you keep in containers first. On Linux it also takes you back out of the `docker` group. Your AWS credentials in `~/.aws` stay, and so do your Terraform projects and anything they created in AWS: run `terraform destroy` in a project first if you want its AWS resources gone.
