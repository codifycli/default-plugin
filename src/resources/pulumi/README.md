# pulumi

[Pulumi](https://www.pulumi.com) is an infrastructure as code tool. You describe the cloud resources you want (servers, databases, buckets, Kubernetes deployments) in a normal programming language such as TypeScript, Python or Go, and `pulumi up` creates or changes them on AWS, Azure, Google Cloud and many other providers to match. People pick it over [terraform](https://codifycli.com/resources/terraform) when they'd rather write loops, functions and tests in a language they already know than learn HCL.

Pulumi remembers what it created for each stack (one copy of your infrastructure, like `dev` or `prod`) in a backend. This resource installs the Pulumi CLI and logs in to the backend you choose.

## How it works

```json
[
  { "type": "node", "version": "lts" },
  { "type": "aws-cli" },
  { "type": "pulumi", "backend": "local" }
]
```

On macOS Codify installs the `pulumi` formula with Homebrew. On Linux, where apt and dnf don't have it, it runs Pulumi's install script, which unpacks the CLI into `~/.pulumi/bin`, and adds that folder to PATH in your shell startup file:

```bash
curl -fsSL https://get.pulumi.com | sh -s -- --silent --no-edit-path
echo 'export PATH="$PATH:$HOME/.pulumi/bin"' >> ~/.zshrc
```

Open a new terminal afterwards so `pulumi` is found.

`backend` is where the state of your stacks goes. Codify runs `pulumi login` for it and reads the backend you're logged in to from `~/.pulumi/credentials.json` on later runs:

| `backend` | Command | State lives in |
|---|---|---|
| `local` | `pulumi login --local` | `~/.pulumi/stacks` on this computer |
| `cloud` | `pulumi login` | Pulumi Cloud, Pulumi's hosted service |
| `s3://my-pulumi-state` | `pulumi login s3://my-pulumi-state` | an S3 bucket, signed in with your AWS credentials |
| `gs://...`, `azblob://...`, `file://...` | `pulumi login <url>` | a Google Cloud or Azure bucket, or any folder |

`cloud` asks for an access token (from app.pulumi.com, under Personal access tokens), or lets you press Enter to log in in the browser. Set `PULUMI_ACCESS_TOKEN` in your environment to skip the question. Pulumi language runtimes aren't installed by this resource: add [node](https://codifycli.com/resources/node), [python](https://codifycli.com/resources/python) or [go](https://codifycli.com/resources/go) for the language your project uses.

With a `local` or bucket backend, Pulumi encrypts your stack's secrets with a passphrase. `pulumi new` and `pulumi up` ask for it, unless `PULUMI_CONFIG_PASSPHRASE` is set.

## Destroying

Destroying runs `pulumi logout`, then uninstalls the Homebrew formula (macOS) or deletes `~/.pulumi/bin` and its PATH line (Linux). The rest of `~/.pulumi` stays: it holds the state of stacks in the local backend, so deleting it would leave your cloud resources running with no record of them. Run `pulumi destroy` in your projects first if you want those resources gone too. Stacks in Pulumi Cloud or a bucket aren't touched.

## Notes

- Switching `backend` logs in to the new one. Stacks don't move with it: use `pulumi stack export` and `pulumi stack import` to move one.
- Provider plugins (the AWS or Kubernetes provider) are downloaded into `~/.pulumi/plugins` the first time a project needs them.
- The [pulumi template](https://codifycli.com/templates/codify/pulumi) sets Pulumi up with a language, a cloud CLI and an editor.
