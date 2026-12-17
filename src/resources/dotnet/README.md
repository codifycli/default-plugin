# dotnet

[.NET](https://dotnet.microsoft.com) is Microsoft's free, open source platform for building apps in C#, F# and Visual Basic: web APIs with ASP.NET Core, command line tools, desktop and mobile apps, games with Unity and Godot. The .NET SDK gives you the `dotnet` command, which creates projects, restores their NuGet packages, builds, runs and tests them.

This resource installs one or more .NET SDKs in your home folder, puts `dotnet` on your PATH, and can install .NET global tools such as `dotnet-ef` (Entity Framework's migrations command).

## How it works

```json
{
  "type": "dotnet",
  "sdkVersions": ["lts", "8.0"],
  "globalTools": ["dotnet-ef", "csharpier"],
  "telemetryOptOut": true
}
```

Codify installs the SDKs with [dotnet-install.sh](https://learn.microsoft.com/dotnet/core/tools/dotnet-install-script), the script Microsoft publishes for installs without admin rights, on both macOS and Linux. Everything goes into `~/.dotnet`, so no password is needed and several SDKs live side by side. By hand that is:

```bash
curl -fsSL https://dot.net/v1/dotnet-install.sh -o dotnet-install.sh
bash dotnet-install.sh --channel LTS --install-dir ~/.dotnet --no-path
```

Then these lines go at the end of your `.zshrc` or `.bashrc`, so `dotnet` and the global tools in `~/.dotnet/tools` are found:

```bash
export DOTNET_ROOT="$HOME/.dotnet"
export PATH="$DOTNET_ROOT:$DOTNET_ROOT/tools:$PATH"
```

Entries in `sdkVersions` can be:

- a channel like `8.0` (or just `8`): its newest SDK is installed, and any installed 8.0 SDK counts
- an exact SDK like `9.0.308`
- `lts`: the newest SDK of the newest long term support release (even numbered releases, supported for three years)
- `latest`: the newest released SDK, LTS or not. Previews are skipped

Codify reads `lts` and `latest` from Microsoft's [release index](https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json) on every plan. When a newer SDK comes out, the next apply installs it and keeps the older one. Without any `sdkVersions`, the newest LTS SDK is installed so `dotnet` works. If you already ran the install script by hand, the SDKs in `~/.dotnet` are kept and counted, and Codify only adds the lines above.

On Linux, .NET needs the ICU library for dates, numbers and text in other languages. Minimal server and container images often don't have it, so Codify installs it with your package manager when it's missing (`libicu-dev` on Debian and Ubuntu, `libicu` on Fedora, `icu` on Arch).

`globalTools` are NuGet packages installed with `dotnet tool install -g`. Only the tools you list are managed, so tools you installed by hand stay installed.

The `dotnet` command sends anonymous usage data to Microsoft. `telemetryOptOut: true` adds `export DOTNET_CLI_TELEMETRY_OPTOUT=1` to your startup file to turn that off.

Open a new terminal after the apply so the PATH change takes effect.

## Destroying

`codify destroy dotnet` asks which SDKs or global tools to remove, or whether to remove .NET itself. Removing an SDK deletes its folder in `~/.dotnet/sdk` (the install script has no uninstall command); the runtime it came with stays in `~/.dotnet/shared` for apps that use it. Removing .NET deletes all of `~/.dotnet` and the lines Codify added to your startup file. Your projects and the NuGet package cache in `~/.nuget` stay.

## Notes

- A .NET installed another way (the Microsoft installer on a Mac puts it in `/usr/local/share/dotnet`, Linux packages in `/usr/lib/dotnet` or `/usr/share/dotnet`) is left alone. Codify only looks at `~/.dotnet`. If both are on your PATH, the one listed first wins: `which dotnet` tells you which.
- For editing C#, VS Code with the C# Dev Kit extension (`ms-dotnettools.csdevkit`) is free, and [Rider](https://codifycli.com/resources/rider) is JetBrains' .NET IDE. Install them with the [vscode](https://codifycli.com/resources/vscode) and [rider](https://codifycli.com/resources/rider) resources.
