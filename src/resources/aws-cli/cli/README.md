# aws-cli

The [AWS CLI](https://aws.amazon.com/cli/) is Amazon's command line tool for Amazon Web Services. With the `aws` command you can manage S3 buckets, EC2 instances, Lambda functions and nearly every other AWS service from a terminal or a script.

This resource installs version 2 of the AWS CLI. To give it credentials, add an [aws-profile](https://codifycli.com/resources/aws-profile). Part of the [AWS CLI group](https://codifycli.com/resources/groups/aws).

## How it works

On Apple silicon Macs, Codify installs the `awscli` formula with Homebrew, which it sets up first when it's missing. On Intel Macs it installs Amazon's official `.pkg`. On Linux, it downloads Amazon's installer for your CPU and runs it. The resource has no parameters:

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

- Configure credentials and regions with [aws-profile](https://codifycli.com/resources/aws-profile).
