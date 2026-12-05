# aws-profile

The [AWS CLI](https://aws.amazon.com/cli/) signs in to AWS with named profiles. Each profile holds an access key and settings like the default region, and you pick one with `--profile` or the `AWS_PROFILE` variable. Most people have one profile per account or role.

This resource writes one profile: its access keys to `~/.aws/credentials` and its region and output format to `~/.aws/config`. It needs the [aws-cli](https://codifycli.com/resources/aws-cli). Part of the [AWS CLI group](https://codifycli.com/resources/groups/aws).

## How it works

Codify writes the profile with `aws configure set`. `profile` defaults to `default`; add one resource per named profile:

```json
[
  { "type": "aws-cli" },
  {
    "type": "aws-profile",
    "awsAccessKeyId": "${{ secrets.user.AWS_ACCESS_KEY_ID }}",
    "awsSecretAccessKey": "${{ secrets.user.AWS_SECRET_ACCESS_KEY }}",
    "region": "us-east-1",
    "output": "json"
  },
  {
    "type": "aws-profile",
    "profile": "staging",
    "csvCredentials": "/Users/ada/Downloads/staging_accessKeys.csv",
    "region": "eu-west-1"
  }
]
```

Give the keys either directly (`awsAccessKeyId` and `awsSecretAccessKey`) or as `csvCredentials`, the path to the CSV file the IAM console offers when you create an access key.

`output` is the default output format: `json`, `yaml`, `text` or `table`. `metadataServiceTimeout` and `metadataServiceNumAttempts` tune how the CLI reaches the EC2 instance metadata service.

Changing a value updates the profile. Destroying the resource removes the profile from both files.

## Notes

- The secret key is hidden in the plan. Keep it out of the config file with a `${{ secrets.user.NAME }}` reference to a value saved on the dashboard.
- For SSO logins, run `aws configure sso` instead; this resource only writes access keys.
