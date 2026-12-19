A web browser is the app you use to open websites. Developers usually want one with good developer tools, the panel that shows a page's code, its network requests and the errors in it, and they test their work in the browser most of their users have.

This template installs one browser. It asks which: Google Chrome (the default), Firefox, Brave, Microsoft Edge, Vivaldi or None. Other templates include it to offer a browser.

### What it does

1. **Installs the browser you picked.** On a Mac it's a Homebrew cask. If the app is already in `/Applications`, Codify leaves it alone.
   ```bash
   brew install --cask google-chrome   # or firefox, brave-browser, microsoft-edge, vivaldi
   ```
   On Linux the browser comes from the company that makes it, so it updates with the rest of your system. That works on Debian, Ubuntu, Fedora, RHEL, Arch and distributions based on them. If the browser is already installed, nothing happens.
   - **Chrome, Edge and Vivaldi on Debian or Ubuntu:** Codify downloads the newest package from the maker's apt repository and installs it. The package adds that repository itself (for Chrome, `/etc/apt/sources.list.d/google-chrome.sources`).
     ```bash
     sudo apt-get install -y ./google-chrome-stable_<version>_amd64.deb
     ```
   - **Brave on Debian or Ubuntu** follows Brave's instructions: it adds Brave's key and repository, then installs `brave-browser`.
   - **Firefox on Debian or Ubuntu** comes from Mozilla's apt repository. Codify adds `/etc/apt/sources.list.d/mozilla.sources` and its key, plus `/etc/apt/preferences.d/mozilla` so apt picks Mozilla's Firefox over Ubuntu's, which only installs the snap. On a fresh Ubuntu desktop Firefox is already there as a snap, so nothing changes.
   - **On Fedora and RHEL**, Codify writes the maker's repository to `/etc/yum.repos.d` (for Chrome, `google-chrome.repo`) and installs it with dnf. Firefox comes from the distribution.
     ```ini
     [google-chrome]
     name=google-chrome
     baseurl=https://dl.google.com/linux/chrome/rpm/stable/$basearch
     enabled=1
     gpgcheck=1
     gpgkey=https://dl.google.com/linux/linux_signing_key.pub
     ```
   - **On Arch**, Firefox and Vivaldi come from Arch's own repositories. Chrome, Edge and Brave are only in the AUR, a collection of build scripts that users share, so Codify downloads the official .deb instead, checks it against the maker's checksum and unpacks it into `/opt` (for Chrome, `/opt/google/chrome`). pacman doesn't track these files, so a system update doesn't update the browser.

   Microsoft only makes Edge for Intel and AMD (x86_64) Linux computers. On an ARM computer the install stops with an error, and Codify warns you before the apply. The other browsers work on both.

Open the developer tools with Cmd+Option+I on a Mac or Ctrl+Shift+I on Linux.

### Uninstalling

`codify uninstall @codify/browser` removes the browser, and on Linux the repository and key that came with it. A browser installed some other way, like Ubuntu's Firefox snap, stays, and Codify says where it is. Your bookmarks and history live in your home folder and stay behind.
