Get a new computer ready for team chat and video calls before your first meeting. This template installs the Slack and Zoom desktop apps, the two most teams ask new people to set up on day one, from their makers' own packages. It can also add a web browser and, on a Mac, keyboard shortcuts that put two windows side by side.

Slack is where the team writes to each other, in channels and direct messages. Zoom runs video meetings: with the app installed, a meeting link opens straight in it. Both are free to install, and you sign in with your work account afterwards. Each one is a question, so you can leave out the one your team doesn't use.

### What it does

1. **Installs Slack**, if you kept it. On a Mac that's Homebrew's cask. On Linux it's the newest package from Slack's release service, installed with your package manager (apt on Debian and Ubuntu, dnf on Fedora). If the package adds Slack's update repository and apt can't read it, that file is taken out again so `apt-get update` keeps working.
   ```bash
   brew install --cask slack                       # macOS
   sudo apt install ./slack-desktop-4.47.69-amd64.deb   # Ubuntu
   ```
2. **Installs Zoom**, if you kept it. On a Mac, Homebrew runs Zoom's installer package, which asks for your password once. On Linux, Codify downloads Zoom's newest package from its own site (a .deb, .rpm or Arch package) and installs it.
   ```bash
   brew install --cask zoom                        # macOS
   sudo apt install ./zoom_amd64.deb               # Ubuntu, from https://zoom.us/client/latest/zoom_amd64.deb
   ```
3. **Installs a web browser** if you picked one, with [@codify/browser](https://codifycli.com/templates/codify/browser).
4. **Installs Rectangle** on a Mac if you asked for window snapping. It starts at login, uses its recommended shortcuts (Control+Option+Left and Right for the halves of the screen, Control+Option+Return to fill it) and snaps a window you drag to an edge. Linux desktops already do this, so it's skipped there.
   ```bash
   brew install --cask rectangle
   defaults write com.knollsoft.Rectangle launchOnLogin -bool true
   ```

Apps that are already installed, from the App Store or the makers' websites, are kept as they are.

### Before you apply

On Linux, Slack and Zoom only make packages for x86_64 computers, and Slack has none for Arch. There, install `slack-desktop` with the AUR or `com.slack.Slack` from Flathub.

### Uninstalling

`codify uninstall @codify/remote-work` uninstalls Slack, Zoom and the browser and Rectangle if they were installed. On a Mac, Homebrew also deletes the apps' local data in `~/Library`, so you sign in again after reinstalling. Your messages and meeting recordings in the cloud stay with your accounts. On Linux, `~/.config/Slack` and `~/.zoom` stay behind.
