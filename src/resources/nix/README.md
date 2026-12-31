# nix

[Nix](https://nixos.org) is a package manager that works on macOS and Linux. Every package lives in its own folder under `/nix/store`, named after a hash of everything it was built from, so two versions of the same tool never clash and installing one thing can't break another. People use it to install command line tools from nixpkgs (one of the largest package collections there is), and to give each project a `flake.nix` that describes the exact tools it needs, so everyone on the team gets the same versions.

This resource installs Nix with the Determinate Nix Installer and installs the packages you list into your Nix profile.

## How it works

```json
[
  {
    "type": "nix",
    "packages": ["ripgrep", "jq", "github:numtide/treefmt#default"]
  }
]
```

Codify downloads the installer from `install.determinate.systems` and runs it as root, the same as:

```bash
curl --proto '=https' --tlsv1.2 -sSf -L https://install.determinate.systems/nix | sh -s -- install --no-confirm
```

The installer creates `/nix` (on macOS a separate APFS volume called Nix Store), adds the `nix-daemon` service and the build users Nix needs, and adds Nix to the shell startup files in `/etc` (`/etc/zshrc`, `/etc/bashrc`, `/etc/profile.d/nix.sh`). Flakes and the `nix` command are turned on. Since 2026 this installer installs Determinate Nix, Determinate Systems' build of Nix, which works with the same nixpkgs and flakes. Open a new terminal after the first apply so `nix` is on your PATH.

On Linux without systemd (most containers), Codify passes `linux --init none`. Nix then runs without its daemon, and only root and users who can use sudo can install packages.

`packages` are installed with `nix profile install` and show up in `~/.nix-profile/bin`. A bare name like `ripgrep` means `nixpkgs#ripgrep`; search [search.nixos.org](https://search.nixos.org/packages) for the names. Anything with a `#` is used as it is, so you can install from any flake. Codify compares the list with `nix profile list`, so `ripgrep` and `nixpkgs#ripgrep` count as the same package. Packages you installed into your profile by hand stay, unless you list them and remove them later.

## Destroying

`codify destroy nix` asks whether to remove some packages from your profile or Nix itself. Removing Nix runs `/nix/nix-installer uninstall --no-confirm`, which deletes `/nix` with every package in it, the daemon, the build users and the lines it added to the files in `/etc`. Your `flake.nix` files and anything outside `/nix` stay.

If Nix was installed some other way (the official script from nixos.org), there is no `/nix/nix-installer` and Codify stops with a link to the manual uninstall steps instead of guessing.

## Notes

- To load a project's dev shell by itself when you `cd` into it, add `nix-direnv` to `packages` and pair it with [direnv](https://codifycli.com/resources/direnv). The [nix template](https://codifycli.com/templates/codify/nix) sets this up.
- Nix can live next to [homebrew](https://codifycli.com/resources/homebrew): whichever comes first in your PATH wins when both have a tool.
- The first `nix profile install` downloads the nixpkgs index, so it takes a little longer than the ones after it.
