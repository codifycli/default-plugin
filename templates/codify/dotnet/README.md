.NET is Microsoft's free, open source platform for writing apps in C# and F#. People use it for web APIs and websites (ASP.NET Core), command line tools, desktop apps and games. The .NET SDK gives you the `dotnet` command, which creates a project, downloads its libraries from NuGet, builds it, runs it and runs its tests.

This template installs the newest long term support (LTS) .NET SDK in your home folder and puts `dotnet` on your PATH. It asks which .NET tools you want, whether to turn off the SDK's usage data, and whether you'd like an editor, an AI coding agent, Git, a browser and a few shell aliases.

### What it does

1. **Sets up Git and GitHub** (if you asked for it) with the [Git + GitHub template](https://codifycli.com/templates/codify/github): your name and email on commits, the GitHub CLI and an SSH key added to your account.

2. **Installs the .NET SDK** into `~/.dotnet` (`~` is your home folder) with `dotnet-install.sh`, the script Microsoft publishes for installs that don't need admin rights. It works the same on macOS and Linux, and SDKs you add later sit next to this one.
   ```bash
   curl -fsSL https://dot.net/v1/dotnet-install.sh -o dotnet-install.sh
   bash dotnet-install.sh --channel LTS --install-dir ~/.dotnet --no-path
   ```
   On Linux, .NET needs the ICU library to handle dates, numbers and text in other languages. If it's missing (common on minimal servers), it gets installed with your package manager, for example `sudo apt install libicu-dev`.

3. **Puts `dotnet` on your PATH** by adding these lines to the end of your `.zshrc` or `.bashrc`. The second folder, `~/.dotnet/tools`, is where .NET tools go.
   ```bash
   export DOTNET_ROOT="$HOME/.dotnet"
   export PATH="$DOTNET_ROOT:$DOTNET_ROOT/tools:$PATH"
   ```
   When you said yes to turning off usage data, one more line goes there too: `export DOTNET_CLI_TELEMETRY_OPTOUT=1`.

4. **Installs the .NET tools you picked**: `dotnet-ef` for Entity Framework Core database migrations, `csharpier` to format C# code, and `dotnet-outdated-tool` to find NuGet packages with newer versions.
   ```bash
   dotnet tool install -g dotnet-ef
   ```

5. **Installs a code editor** if you picked one. VS Code comes with Microsoft's C# Dev Kit extension (`ms-dotnettools.csdevkit`) and this in its `settings.json`, so C# files are formatted when you save:
   ```json
   { "[csharp]": { "editor.formatOnSave": true } }
   ```
   Rider is JetBrains' IDE for .NET, a much larger download, free for non-commercial use.

6. **Installs an AI coding agent**: Claude Code unless you chose Codex or None. Both run in your terminal and ask you to sign in the first time.

7. **Installs a web browser** for testing your web apps, if you picked one, with the [browser template](https://codifycli.com/templates/codify/browser).

8. **Adds shell aliases** if you asked for them: `dr` for `dotnet run`, `dw` for `dotnet watch` (restarts your app when you save a file), `db` for `dotnet build` and `dt` for `dotnet test`.

When it's done, open a new terminal and try `dotnet new console -o hello && cd hello && dotnet run`.

### Uninstalling

`codify uninstall @codify/dotnet` deletes `~/.dotnet` (every SDK and runtime in it, and the .NET tools) and removes the lines it added to your shell startup file. It also removes the editor, AI agent, browser and aliases it installed. Your projects and NuGet's download cache in `~/.nuget` stay. A .NET installed another way, such as Microsoft's Mac installer in `/usr/local/share/dotnet`, isn't touched.
