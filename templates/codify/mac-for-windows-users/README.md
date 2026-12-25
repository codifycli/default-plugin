Moving from Windows to a Mac is mostly pleasant, until your hands go looking for things that aren't there. Dragging a window to the side of the screen doesn't snap it to half the screen. Alt+Tab is Command+Tab, and it switches between apps, not windows. The mouse wheel scrolls the wrong way, F5 turns the keyboard light down instead of refreshing, and copy is Command+C instead of Ctrl+C.

This template fixes the ones that bother people most. It installs two small free apps for window snapping and window switching, changes the scroll direction, and can move the function keys and copy and paste back to where Windows has them. Every change is a question, so you keep what you like about the Mac.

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

Rectangle and AltTab move and show other apps' windows, so macOS makes you allow them by hand. Open each one from Applications once, then turn it on under **System Settings › Privacy & Security › Accessibility** (AltTab also asks for **Screen Recording**, which it uses for the window previews). Codify can't flip those switches for you.

### Uninstalling

`codify uninstall @codify/mac-for-windows-users` uninstalls Rectangle (and deletes the preferences Codify gave it) and AltTab, puts Command and Control back, and resets the scroll direction and function keys to the macOS defaults.
