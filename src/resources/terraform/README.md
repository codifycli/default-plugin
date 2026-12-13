# terraform

[Terraform](https://developer.hashicorp.com/terraform) is HashiCorp's infrastructure as code tool. You describe cloud resources (servers, databases, DNS records) in configuration files, and Terraform creates or changes them to match.

This resource installs the Terraform CLI from HashiCorp's release archive.

## How it works

Codify picks the build for your OS and CPU from HashiCorp's release list, downloads it and moves the `terraform` binary into `directory` (`/usr/local/bin` by default). If that directory isn't on your PATH, Codify adds it to your shell RC file. Set `version` to install a specific release instead of the latest:

```json
[
  {
    "type": "terraform",
    "version": "1.9.8"
  }
]
```

Changing `version` installs that release on the next apply. `version` also takes:

- a range like `">=1.4"`: a Terraform you already have is kept when it's inside the range, otherwise Codify installs the newest release inside it. The plan shows which one
- `"latest"`: the newest release, upgraded when HashiCorp publishes a new one
- `"current"`: keeps whatever Terraform you have, and installs the newest release only if there's none

`1.9` means the newest 1.9.x.

## Destroying

Destroying deletes the `terraform` binary, or uninstalls it with Homebrew if that's how it was installed, and removes the PATH line Codify added.

## Notes

- Writing to `/usr/local/bin` needs administrator rights, so expect a password prompt.
- To switch between Terraform versions per project, consider [asdf](https://codifycli.com/resources/asdf) with the `terraform` plugin instead.
