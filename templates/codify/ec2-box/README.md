Amazon EC2 lets you rent a Linux server in Amazon's data centers. You pay by the second while the server is running. This is useful when you have a job that's too big or slow for your laptop, or when you want to try something on a machine you can throw away afterwards.

SSH connects you to the server, logging you in to the server's terminal from your terminal. SSH uses a key that's split into two halves: a public half that you put on the server, and a private half that you keep on your computer and use to prove you are who you say you are.

This template installs the AWS CLI (Amazon's command line tool), ensures you have an SSH key and launches one EC2 server you can log in to. It prompts for the AWS profile and region to use, a name for the server, its size, its operating system and a script to run the first time it boots.

### Before you apply

First, run `aws configure` (with an access key) or `aws sso login` (if your company uses the AWS access portal) to set up credentials for your AWS account. The profile must have permission to manage EC2 and read SSM parameters, which `AmazonEC2FullAccess` covers.

The server costs about $0.02 an hour for the default `t3.small` while it runs. `t3.micro` is in the free tier for new accounts.

### What it does

1. **Installs the AWS CLI.** On Linux, Codify downloads Amazon's installer for your CPU and runs it. On a Mac with Apple silicon and Homebrew it runs `brew install awscli`, and other Macs get Amazon's `.pkg` from https://awscli.amazonaws.com/AWSCLIV2.pkg.
   ```bash
   curl -o awscliv2.zip https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip   # aarch64 on ARM
   unzip -q awscliv2.zip
   sudo ./aws/install
   ```

2. **Creates an SSH key** at `~/.ssh/id_ed25519` (`~` is your home folder), without a passphrase. The public half is `~/.ssh/id_ed25519.pub`. If you already have a key there, it's kept.
   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N ""
   ```

3. **Finds the newest system image.** An image (AMI) is the operating system the server starts from. Codify looks up the latest Ubuntu 24.04 for the server's CPU in the list Amazon and Canonical publish. A `t4g` server is ARM, and the others are x86.
   ```bash
   aws ssm get-parameter --region us-east-1 \
     --name /aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id
   ```

4. **Uploads your public key** to AWS as the key pair `codify-codify-box`, so the server lets you in with it.
   ```bash
   aws ec2 import-key-pair --key-name codify-codify-box --public-key-material fileb://~/.ssh/id_ed25519.pub
   ```

5. **Opens SSH to your IP address only.** Codify looks up your public IP at checkip.amazonaws.com and creates a firewall rule (a security group) called `codify-codify-box` that only lets that address reach port 22. If you move to another network, your IP changes and you'll need to add the new one to the group in the EC2 console.
   ```bash
   aws ec2 create-security-group --group-name codify-codify-box --description "SSH access to codify-box"
   aws ec2 authorize-security-group-ingress --group-id sg-0123 --protocol tcp --port 22 --cidr 203.0.113.7/32
   ```

6. **Launches the server**, tagged with the name `codify-box`, and waits until it runs. Codify finds it by that name on later runs, so applying again doesn't launch a second one. Your script runs once, as root, while the server boots. The default only writes a file so you can see it worked:
   ```bash
   #!/bin/bash
   echo "Hello from Codify" > /var/tmp/codify-hello.txt
   ```
   ```bash
   aws ec2 run-instances --image-id ami-0123 --instance-type t3.small --count 1 \
     --key-name codify-codify-box --security-group-ids sg-0123 \
     --user-data file://script.sh --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=codify-box}]'
   ```
   At the end Codify prints the `ssh` command to log in. The user is `ubuntu` on Ubuntu, `ec2-user` on Amazon Linux and `admin` on Debian. Your script may still be running at that point, and `tail -f /var/log/cloud-init-output.log` on the server shows its progress.

### Uninstalling

`codify uninstall @codify/ec2-box` terminates the server and its disk, deleting everything on it. It deletes the `codify-codify-box` security group and key pair and uninstalls the AWS CLI. It deletes `~/.ssh/id_ed25519` and `id_ed25519.pub`, even if you had that key before, so if you use that key elsewhere, back it up first. It doesn't delete your AWS profiles in `~/.aws`.
