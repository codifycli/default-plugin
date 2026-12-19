macOS leaves out a few things people expect from a computer, like snapping a window to half the screen with a shortcut or seeing every open window when you switch apps. Small free apps fill those gaps, and most Mac users end up installing a handful of them.

This template installs the ones you pick, through Homebrew, a package manager that installs Mac apps with one command. It asks one question: which apps you want. Rectangle and AltTab are picked by default. The apps only run on macOS, so on Linux the template installs nothing and warns you before the apply.

### What it does

1. **Installs the apps you picked** into `/Applications`. For the default picks that's:
   ```bash
   brew install --cask rectangle alt-tab
   ```
   - **Rectangle** (`rectangle`) moves windows to halves, thirds and corners with keyboard shortcuts. Ctrl+Option+Left Arrow puts the window on the left half.
   - **AltTab** (`alt-tab`) is a Windows-style switcher that shows each window with a preview. Hold Option and press Tab.
   - **Mac Mouse Fix** (`mac-mouse-fix`) gives mice from other brands smooth scrolling and lets you use their extra buttons for gestures.
   - **BetterDisplay** (`betterdisplay`) adds sharper scaling and more resolutions for external monitors.
   - **Stats** (`stats`) shows CPU, memory, network and battery use in the menu bar.

   An app you already installed by dragging it into `/Applications` is skipped.

Open each app once after the apply. Most of them ask for Accessibility permission (**System Settings › Privacy & Security › Accessibility**), which they need to move windows or read the mouse.

### Uninstalling

`codify uninstall @codify/macos-tools` asks which apps to remove, with the ones you picked ticked. Homebrew is only removed if you tick it too.
