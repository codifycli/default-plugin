# dotnet

[.NET](https://dotnet.microsoft.com) is Microsoft's free, open source platform for building apps in C#, F# and Visual Basic. You can build web APIs with ASP.NET Core, command line tools, desktop and mobile apps, and games with Unity and Godot. The .NET SDK provides the `dotnet` command to create, restore, build, run and test projects with their NuGet packages.

This resource installs one or more .NET SDKs into your home folder, adds `dotnet` to your PATH, and can install .NET global tools (such as `dotnet-ef`, the Entity Framework migrations command).

## How it works

```json
{
  "type": "dotnet",
  "sdkVersions": ["lts", "8.0"],
  "globalTools": ["dotnet-ef", "csharpier"],
  "telemetryOptOut": true
}
```

On macOS and Linux, Codify installs the SDKs using [dotnet-install.sh](https://learn.microsoft.com/dotnet/core/tools/dotnet-install-script), Microsoft's script for installing without admin rights. This installs everything to `~/.dotnet`, avoiding the need for a password, and allowing several SDKs to be installed side by side. Manually, this looks like:

```bash
curl -fsSL https://dot.net/v1/dotnet-install.sh -o dotnet-install.sh
bash dotnet-install.sh --channel LTS --install-dir ~/.dotnet --no-path
```

Then add these lines to the end of your `.zshrc` or `.bashrc` to make sure `dotnet` and the global tools in `~/.dotnet/tools` are found:

```bash
export DOTNET_ROOT="$HOME/.dotnet"
export PATH="$DOTNET_ROOT:$DOTNET_ROOT/tools:$PATH"
```

Entries in `sdkVersions` can be:

- a channel like `8.0` (or just `8`): its newest SDK is installed, and any installed 8.0 SDK counts
- an exact SDK like `9.0.308`
- `lts`: the newest SDK of the newest long term support release (even numbered releases, supported for three years)
- `latest`: the newest released SDK, LTS or not. Previews are skipped

Every plan, Codify reads `lts` and `latest` from Microsoft's [release index](https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json). When Microsoft releases a newer SDK, the next apply installs the new SDK and keeps the old one. If you don't specify `sdkVersions`, then the newest LTS SDK is installed so you have a working `dotnet`. If you've previously run the install script by hand, Codify keeps and counts the SDKs in `~/.dotnet` and only adds the lines above.

.NET uses the ICU library on Linux to handle text, numbers and dates in other languages. Minimal server and container images frequently lack this library, so Codify uses your package manager to install it if it's missing (`libicu-dev` on Debian and Ubuntu, `libicu` on Fedora, `icu` on Arch).

`globalTools` are NuGet packages installed with `dotnet tool install -g`. Only the tools you list are managed, so if you install a tool by hand, it stays installed.

By default, the `dotnet` command will send anonymous usage data to Microsoft. To opt out, set `telemetryOptOut: true` which adds `export DOTNET_CLI_TELEMETRY_OPTOUT=1` to your startup file.

After the apply, open a new terminal for the PATH change to take effect.

## Destroying

Running `codify destroy dotnet` prompts you to select which SDKs or global tools to remove, or whether to remove .NET itself. Removing an SDK deletes its folder in `~/.dotnet/sdk` (the install script has no uninstall command), leaving the runtime that came with it in `~/.dotnet/shared` for any apps that use it. Removing .NET deletes the whole `~/.dotnet` folder and the lines Codify added to your startup file. Your projects and the NuGet package cache in `~/.nuget` remain.

## Notes

- A .NET installed another way (the Microsoft installer on a Mac puts it in `/usr/local/share/dotnet`, Linux packages in `/usr/lib/dotnet` or `/usr/share/dotnet`) is left alone. Codify only looks at `~/.dotnet`. If both are on your PATH, the one listed first wins: `which dotnet` tells you which.
- For editing C#, VS Code with the C# Dev Kit extension (`ms-dotnettools.csdevkit`) is free, and [Rider](https://codifycli.com/resources/rider) is JetBrains' .NET IDE. Install them with the [vscode](https://codifycli.com/resources/vscode) and [rider](https://codifycli.com/resources/rider) resources.
