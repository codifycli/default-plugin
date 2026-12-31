Nix is a package manager for macOS and Linux. It keeps every package in its own folder under `/nix/store`, so two versions of the same tool never clash, and a project can describe the exact tools it needs in a file called `flake.nix`. Run `nix develop` in that project and you get a shell with those tools, on any computer, without installing them for the whole system. Leave the shell and they're gone again.

This template installs Nix and can hook it into direnv, so a project's tools load as soon as you `cd` into its folder. It asks whether to set up direnv, whether to create an example project, and which editor and AI coding agent you want.

### Before you apply

The Nix installer needs your password once, because it creates `/nix` (on a Mac, a disk volume of its own), a background service and a few system users that build packages.

### What it does

1. **Installs Nix** with the Determinate Nix Installer, with flakes turned on. It adds Nix to the shell startup files in `/etc`, so open a new terminal afterwards.
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf -L https://install.determinate.systems/nix | sh -s -- install --no-confirm
   ```
2. **Installs direnv and nix-direnv**, if you said yes to direnv. direnv runs a folder's `.envrc` when you enter it, and its hook goes at the end of your `.zshrc` or `.bashrc`. nix-direnv teaches it `use flake` and keeps a copy of each project's shell, so it opens instantly the next time.
   ```bash
   nix profile install nixpkgs#nix-direnv
   echo 'eval "$(direnv hook zsh)"' >> ~/.zshrc
   ```
   Then it writes this line to `~/.config/direnv/lib/nix-direnv.sh` (`~` is your home folder). direnv loads every file in that folder, so a `direnvrc` of your own isn't touched:
   ```bash
   source $HOME/.nix-profile/share/nix-direnv/direnvrc
   ```
3. **Creates an example project**, if you asked for one, in `~/projects/nix-example` by default. Its `flake.nix` gives the folder a shell with Node.js, Python and jq:
   ```nix
   devShells = forEachSystem (pkgs: {
     default = pkgs.mkShell {
       packages = [ pkgs.nodejs pkgs.python3 pkgs.jq ];
     };
   });
   ```
   With direnv it also gets an `.envrc` that says `use flake`. Files that are already there aren't overwritten.
4. **Sets up your editor**, if you picked one. VS Code or Cursor gets the Nix IDE extension for `.nix` files and the direnv extension, which loads the project's shell inside the editor too.
5. **Installs an AI coding agent**, if you picked one: Claude Code or Codex.

To use direnv in a project of your own, add a `flake.nix` and run:

```bash
echo 'use flake' > .envrc
direnv allow
```

direnv asks for `direnv allow` again whenever the `.envrc` changes, so a repository you just cloned can't run anything in your shell until you've looked at it.

### Uninstalling

`codify uninstall @codify/nix` runs `/nix/nix-installer uninstall`, which deletes `/nix` with every package in it, the background service and the build users. It also removes direnv, its hook and `~/.config/direnv/lib/nix-direnv.sh`, and the editor and agent if they were installed. The example project's `flake.nix` and `.envrc` are deleted too (the folder stays, along with anything else you put in it), so copy them somewhere first if you built on them. Your own projects' `flake.nix` files aren't touched.
