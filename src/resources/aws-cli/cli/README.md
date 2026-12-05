# aws-cli

Installs [AWS CLI v2](https://aws.amazon.com/cli/), the `aws` command for managing Amazon Web Services from the terminal.

## How it works

On Apple silicon Macs with Homebrew, Codify installs the `awscli` formula. On other Macs, it installs Amazon's official `.pkg`. On Linux, it downloads Amazon's installer for your CPU and runs it. The resource has no parameters:

```json
[
  { "type": "aws-cli" },
  {
    "type": "aws-profile",
    "awsAccessKeyId": "${{ secrets.user.AWS_ACCESS_KEY_ID }}",
    "awsSecretAccessKey": "${{ secrets.user.AWS_SECRET_ACCESS_KEY }}",
    "region": "us-east-1"
  }
]
```

Destroying the resource uninstalls the CLI. Your profiles in `~/.aws` stay.

## Notes

- Configure credentials and regions with [aws-profile](../profile/README.md).
