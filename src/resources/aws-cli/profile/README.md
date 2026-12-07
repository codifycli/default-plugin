# aws-profile

The [AWS CLI](https://aws.amazon.com/cli/) signs in to AWS with named profiles. Each profile says how to sign in (through your company's AWS access portal, or with an access key) and holds settings like the default region. You pick one with `--profile` or the `AWS_PROFILE` variable. Most people have one profile per account or role.

This resource writes one profile: its sign-in settings and its region and output format to `~/.aws/config`, and access keys (if you use them) to `~/.aws/credentials`. It needs the [aws-cli](https://codifycli.com/resources/aws-cli). Part of the [AWS CLI group](https://codifycli.com/resources/groups/aws).

## How it works

If your organization uses IAM Identity Center (AWS SSO), set `sso`. Codify writes an `[sso-session]` section with the portal URL and a profile pointing at the account and role. No keys are stored on the machine: after apply, sign in with `aws sso login --profile dev`, which opens the browser.

```json
[
  { "type": "aws-cli" },
  {
    "type": "aws-profile",
    "profile": "dev",
    "sso": {
      "startUrl": "https://my-company.awsapps.com/start",
      "region": "us-east-1",
      "accountId": "111122223333",
      "roleName": "AdministratorAccess"
    },
    "region": "us-east-1"
  }
]
```

The session is named after the profile. Set `sso.sessionName` to the same value on several profiles (one per account or role) so one login covers all of them.

For access keys, Codify writes the profile with `aws configure set`. `profile` defaults to `default`; add one resource per named profile:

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

Give the keys either directly (`awsAccessKeyId` and `awsSecretAccessKey`) or as `csvCredentials`, the path to the CSV file the IAM console offers when you create an access key. You can also leave both `sso` and the keys out: Codify then only sets the region and output, and you sign in later with `aws configure` or `aws configure sso`.

`output` is the default output format: `json`, `yaml`, `text` or `table`. `metadataServiceTimeout` and `metadataServiceNumAttempts` tune how the CLI reaches the EC2 instance metadata service.

Changing a value updates the profile. Destroying the resource removes the profile from both files, and its `[sso-session]` section when no other profile uses it.

## Notes

- The secret key is hidden in the plan. Keep it out of the config file with a `${{ secrets.user.NAME }}` reference to a value saved on the dashboard.
- SSO logins expire (usually after 8 to 12 hours). Run `aws sso login --profile <name>` again when a command says the token expired.
- `AWS_CONFIG_FILE` and `AWS_SHARED_CREDENTIALS_FILE` are respected if you keep the files somewhere else.
