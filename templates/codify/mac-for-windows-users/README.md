Switching from Windows to a Mac is a mostly pleasant experience, until your hands start looking for things that aren't there. Alt+Tab is now Command+Tab, and it switches between apps, not windows. The mouse wheel scrolls the wrong way. Copy is Command+C, not Ctrl+C. F5 turns the keyboard light down instead of refreshing, and dragging a window to the side of the screen doesn't snap it to half the screen.

This template installs two small free apps for window snapping and window switching, changes the scroll direction, and can move the function keys and copy and paste back to where Windows has them, fixing the things that bother people most. Every change is a question, so you can keep what you like about the Mac.

### What it does

1. **Snaps windows** with [Rectangle](https://rectangleapp.com), if you said yes. Drag a window to the left or right edge and it fills that half, into a corner for a quarter, or press Ctrl+Option and an arrow key. Rectangle is installed with Homebrew into `/Applications/Rectangle.app`, then set to start when you log in, use its recommended shortcuts, snap when you drag, and treat Left Half then Top Half as the top left quarter, like Windows key + arrows:
   ```bash
   brew install --cask rectangle
   defaults write com.knollsoft.Rectangle launchOnLogin -bool true
   defaults write com.knollsoft.Rectangle alternateDefaultShortcuts -bool true
   defaults write com.knollsoft.Rectangle windowSnapping -int 1
   defaults write com.knollsoft.Rectangle gapSize -float 0
   defaults write com.knollsoft.Rectangle halvesPreserveOtherAxisSize -bool true
   ```
   The gap is the number you picked.

2. **Adds Alt+Tab** with [AltTab](https://alt-tab-macos.netlify.app), if you said yes. Hold Option (the Alt key on a PC keyboard) and press Tab to see a preview of every open window.
   ```bash
   brew install --cask alt-tab
   ```

3. **Sets the scroll direction.** Unless you keep the Mac's natural scrolling, the page moves the way a Windows mouse wheel moves it. This one setting covers the mouse and the trackpad.
   ```bash
   defaults write NSGlobalDomain com.apple.swipescrolldirection -bool false
   ```

4. **Sets the function keys.** If you said yes, F1 to F12 act as function keys and the brightness and volume keys need Fn. With no, they stay as macOS has them.

5. **Swaps Command and Control**, if you asked for Ctrl shortcuts, so Ctrl+C copies and Ctrl+V pastes. Codify remaps the keys with macOS's `hidutil` and writes a LaunchAgent that does it again every time you log in. See [modifier-keys](https://codifycli.com/resources/modifier-keys) for the details.

### Before you use it

Because Rectangle and AltTab move and show other apps' windows, macOS requires you to allow them by hand. Launch each from Applications once, then enable it under **System Settings › Privacy & Security › Accessibility** (AltTab additionally requires **Screen Recording** to show window previews). Codify cannot do this for you.

### Uninstalling

Running `codify uninstall @codify/mac-for-windows-users` uninstalls Rectangle (and deletes the preferences that Codify set) and AltTab, restores the Command and Control keys, and resets the function keys and scroll direction to the macOS defaults.
