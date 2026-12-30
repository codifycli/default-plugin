# wsl

WSL (Windows Subsystem for Linux) runs a real Linux distribution, such as Ubuntu or Debian, inside Windows. Developers use it to get Linux tools, shells and package managers on a Windows machine without a separate virtual machine or dual boot. WSL 2 runs each distribution in a lightweight virtual machine with a real Linux kernel.

This resource installs WSL itself when it is missing, installs the distribution you name, creates your Linux user with sudo rights and makes it the user `wsl` logs in as. It can also make the distribution the default one. Part of the [WSL group](https://codifycli.com/resources/groups/wsl).

## How it works

When WSL isn't installed, Codify runs `wsl --install --no-distribution` as an administrator. This turns on the Windows features WSL needs, and Windows usually has to restart before WSL works. Codify then asks for a restart and stops the apply there. After the restart, applying again installs the distribution.

Codify installs the distribution with `wsl --install -d <distro> --no-launch`, so it doesn't start yet. Then Codify creates your user as root with `useradd`, with a home folder, bash as its shell and the group that may use sudo (`sudo` on Debian and Ubuntu, `wheel` on Fedora, openSUSE and Arch). The password goes to `chpasswd` through its standard input, so it never shows up on a command line. On Arch, Codify installs sudo and lets the `wheel` group use it, since the Arch image comes without either. Last, it makes your user the one `wsl` logs in as and marks the distribution's first-launch setup as done (`DefaultUid` and `RunOOBE` in the distribution's WSL registry key), so Ubuntu doesn't ask you for another user the first time you open it.

The default user is set with `wsl --manage <distro> --set-default-user`. Older WSL versions don't have that command, so Codify writes `default=<user>` in the `[user]` section of the distribution's `/etc/wsl.conf` instead and stops the distribution so the change takes effect.

Between runs Codify reads which distributions are installed (`wsl --list --verbose`), which one is the default and which user the distribution logs in as. Changing `username` creates that user if needed and makes it the default user; the old user stays. The password is only used to create a user and is never read back, so changing it later does nothing.

```json
[
  {
    "type": "wsl",
    "distribution": "Ubuntu-24.04",
    "username": "dev",
    "password": "${{ secrets.user.WSL_PASSWORD }}",
    "setDefault": true
  }
]
```

## Destroying

`codify destroy wsl` runs `wsl --unregister <distro>`. This removes the distribution and everything in it: your home folder, installed packages and any projects you kept inside Linux. Back up what you want to keep first. WSL itself stays installed, along with your other distributions.

## Notes

- `distribution` takes the names of `wsl --list --online`: `Ubuntu` is the latest Ubuntu LTS, `Ubuntu-24.04` pins a release, and `Debian`, `archlinux`, `FedoraLinux-45`, `openSUSE-Tumbleweed` and `kali-linux` are also offered.
- Codify needs a full Linux distribution under WSL 2. A distribution still on WSL 1 is converted when Codify installs it; an existing one is refused with the command to convert it (`wsl --set-version <distro> 2`). Distributions without bash, like the ones Docker Desktop and Rancher Desktop create, are refused.
- WSL 2 needs virtualization turned on in your computer's firmware settings (often called Intel VT-x or AMD-V). Most recent PCs have it on.
- Use [winget](https://codifycli.com/resources/winget) for the Windows apps that go with it, such as Windows Terminal or VS Code.
