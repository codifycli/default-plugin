# unzip

unzip is a command line tool that unpacks `.zip` files. Plenty of developer tools are downloaded as a zip (the AWS CLI, Terraform, the JetBrains plugins), so something has to open them. Most Linux desktops come with unzip, but minimal installs (Ubuntu and Debian server images, containers, fresh VMs) often don't.

This resource installs unzip with the system package manager. Linux only: macOS opens zip files on its own.

## How it works

Codify runs `command -v unzip` to see whether it's there, and installs the `unzip` package (apt, dnf, yum, pacman...) when it isn't. There's nothing to configure.

You rarely need to declare it. Resources that unpack a zip on Linux require it, such as [aws-cli](https://codifycli.com/resources/aws-cli), [terraform](https://codifycli.com/resources/terraform), [fnm](https://codifycli.com/resources/fnm) and the JetBrains IDEs. Codify adds `unzip` to the plan when one of them is in your config, and installs it before them. When unzip is already installed, it shows as no change.

```json
[
  { "type": "unzip", "os": ["linux"] },
  { "type": "aws-cli", "os": ["linux"] }
]
```

## Destroying

Destroying this resource does nothing. Other software on your computer may rely on unzip, so Codify leaves it installed.

## Notes

- Installing needs administrator rights, so Codify asks for your sudo password if it doesn't have it yet.
