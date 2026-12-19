import { describe, expect, it } from 'vitest';

import { helperInstallCommand } from './aur-helper.js';
import { parseForeignPackages } from './install-parameter.js';

describe('aur', () => {
  it('builds the install command of each helper without prompts', () => {
    expect(helperInstallCommand('yay', ['spotify', 'google-chrome'])).toBe(
      "yay -S --needed --noconfirm --sudoloop --answerdiff None --answerclean None --removemake 'spotify' 'google-chrome'",
    );
    expect(helperInstallCommand('paru', ['zoom'])).toBe("paru -S --needed --noconfirm --sudoloop --skipreview --removemake 'zoom'");
  });

  it('quotes package names', () => {
    expect(helperInstallCommand('yay', ['a;rm -rf ~'])).toContain("'a;rm -rf ~'");
  });

  it('parses pacman -Qqm output', () => {
    expect(parseForeignPackages('yay-bin\nspotify\n\n')).toEqual(new Set(['yay-bin', 'spotify']));
  });
});
