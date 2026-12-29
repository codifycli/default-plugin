# aws-ec2-instance

[Amazon EC2](https://aws.amazon.com/ec2/) rents virtual servers by the second. You choose a size (the instance type) and operating system image, and get a Linux machine you can SSH into. You might use one to run a long job on a bigger machine than your laptop, to build for a different CPU, or to try a script somewhere you can throw away afterwards.

This resource launches a single instance using the AWS CLI and keeps it at the size and state you set. It can upload an SSH public key, open SSH to your IP, and run a script on first boot. It requires the [aws-cli](https://codifycli.com/resources/aws-cli) and credentials, typically via an [aws-profile](https://codifycli.com/resources/aws-profile). Part of the [AWS CLI group](https://codifycli.com/resources/groups/aws).

## How it works

Codify locates the instance by its `Name` tag (`instanceName`) in the profile's region. If it doesn't find one, it:

1. Looks up the newest AMI for `image` (Ubuntu 24.04 by default) through AWS's public SSM parameters, for the CPU of the instance type. Types with a `g` after the generation number (`t4g`, `m7g`) are ARM (Graviton).
2. Uploads `sshPublicKey` as the key pair `codify-<instanceName>`, unless you give an existing `keyName`.
3. Creates the security group `codify-<instanceName>` in the default VPC, allowing SSH (port 22) from `sshAllowedCidrs`. Without them it looks up your public IP at checkip.amazonaws.com and allows only that. Set `securityGroupIds` to use your own groups instead.
4. Launches the instance with `userData` as its first boot script, waits until it runs and prints the `ssh` command to connect.

```json
[
  { "type": "aws-cli" },
  {
    "type": "aws-profile",
    "awsAccessKeyId": "${{ secrets.user.AWS_ACCESS_KEY_ID }}",
    "awsSecretAccessKey": "${{ secrets.user.AWS_SECRET_ACCESS_KEY }}",
    "region": "us-east-1"
  },
  {
    "type": "aws-ec2-instance",
    "instanceName": "scratch",
    "instanceType": "c7i.2xlarge",
    "sshPublicKey": "~/.ssh/id_ed25519.pub",
    "diskSizeGb": 50,
    "userData": "#!/bin/bash\napt-get update\napt-get install -y build-essential\n"
  }
]
```

The user data script runs once, as root, while the machine boots. Apply returns before it finishes. To watch it, SSH in and run `tail -f /var/log/cloud-init-output.log`. To run a script again later, SSH in and run it there.

The SSH user depends on the image: `ubuntu` for Ubuntu, `ec2-user` for Amazon Linux 2023, `admin` for Debian 12. Given an AMI id, Codify cannot tell what user to use, so check the image's documentation.

On an existing instance you can change two things:

- `instanceType`: Codify stops the instance, changes the type and starts it again. Moving between ARM and x86 types isn't possible, so it refuses.
- `state`: `stopped` shuts the machine down. You keep paying for the disk but not for the CPU. Set it back to `running` to start it. The public IP changes after a stop.

When you change `image`, the old instance is replaced with a new instance. All other settings (`userData`, `sshPublicKey`, `diskSizeGb`, the security group) are used only at launch.

## Destroying

Destroying terminates the instance and its disk. If Codify created the `codify-<instanceName>` security group and key pair, it deletes them. It does not delete key pairs or groups you passed in with `keyName` or `securityGroupIds`.

## Notes

- Instances cost money while they run. `t3.micro` is in the AWS free tier for new accounts.
- The profile needs EC2 permissions and `ssm:GetParameter` (to look up the image). `AmazonEC2FullAccess` covers both.
- The region needs a default VPC whose subnets give out public IPs. New accounts have one. Without it the instance has no public address and Codify says so.
- Your public IP changes when you switch networks. Add the new one to the `codify-<instanceName>` security group in the console, or list a wider range in `sshAllowedCidrs` before the first apply.
- To create a key to log in with, add an [ssh-key](https://codifycli.com/resources/ssh-key).
