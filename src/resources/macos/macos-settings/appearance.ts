export const APPEARANCE_MODES = ['light', 'dark', 'auto'] as const;
export type AppearanceMode = typeof APPEARANCE_MODES[number];

/**
 * Reads the appearance from the two NSGlobalDomain keys macOS uses:
 * - AppleInterfaceStyleSwitchesAutomatically = 1 means "Auto" (AppleInterfaceStyle then follows the time of day)
 * - AppleInterfaceStyle = "Dark" means dark mode; the key is missing in light mode
 */
export function appearanceFromDefaults(interfaceStyle: string | null, switchesAutomatically: boolean | null): AppearanceMode {
  if (switchesAutomatically) {
    return 'auto';
  }

  return interfaceStyle?.trim().toLowerCase() === 'dark' ? 'dark' : 'light';
}

/** The defaults commands that store an appearance mode. */
export function appearanceDefaultsCommands(mode: AppearanceMode): string[] {
  switch (mode) {
    case 'auto': {
      return [
        'defaults write NSGlobalDomain AppleInterfaceStyleSwitchesAutomatically -bool true',
      ];
    }

    case 'dark': {
      return [
        'defaults delete NSGlobalDomain AppleInterfaceStyleSwitchesAutomatically',
        'defaults write NSGlobalDomain AppleInterfaceStyle -string Dark',
      ];
    }

    case 'light': {
      return [
        'defaults delete NSGlobalDomain AppleInterfaceStyleSwitchesAutomatically',
        'defaults delete NSGlobalDomain AppleInterfaceStyle',
      ];
    }
  }
}

/**
 * Switches light and dark right away. `defaults` alone only applies after logging out.
 * The first run asks for permission to control System Events.
 */
export function appearanceAppleScriptCommand(mode: Exclude<AppearanceMode, 'auto'>): string {
  return `osascript -e 'tell application "System Events" to tell appearance preferences to set dark mode to ${mode === 'dark'}'`;
}
