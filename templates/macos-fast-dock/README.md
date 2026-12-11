An auto-hiding Dock saves screen space, but macOS waits about half a second before it starts sliding back in. System Settings has no option for that delay.

This template turns on auto-hide and sets the hidden `autohide-delay` preference to 0, so the Dock shows up as soon as your pointer touches the edge. You pick how long the slide-in animation takes (0 for none).

To undo it, run `defaults delete com.apple.dock autohide-delay; defaults delete com.apple.dock autohide-time-modifier; killall Dock`.
