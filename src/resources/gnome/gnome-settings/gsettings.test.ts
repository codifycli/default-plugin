import { describe, expect, it } from 'vitest';

import {
  DOCK_KEYS,
  MOUSE_KEYS,
  appearanceFromColorScheme,
  colorSchemeFor,
  formatGVariant,
  gtkThemeFor,
  isGnomeDesktop,
  parseGVariant,
  usesMemoryBackend,
} from './gsettings.js';

describe('gsettings helpers', () => {
  it('parses gsettings get output', () => {
    expect(parseGVariant('true\n')).toBe(true);
    expect(parseGVariant('false')).toBe(false);
    expect(parseGVariant('uint32 500')).toBe(500);
    expect(parseGVariant('48')).toBe(48);
    expect(parseGVariant('-0.25')).toBe(-0.25);
    expect(parseGVariant('0.0')).toBe(0);
    expect(parseGVariant("'prefer-dark'")).toBe('prefer-dark');
    expect(parseGVariant("'it\\'s'")).toBe("it's");
    expect(parseGVariant('@as []')).toBeUndefined();
    expect(parseGVariant('')).toBeUndefined();
  });

  it('formats gsettings set values', () => {
    expect(formatGVariant(true)).toBe('true');
    expect(formatGVariant(-0.5)).toBe('-0.5');
    expect(formatGVariant('prefer-dark')).toBe(`"'prefer-dark'"`);
    expect(formatGVariant('a"$b')).toBe(`"'a\\"\\$b'"`);
  });

  it('detects the memory backend', () => {
    expect(usesMemoryBackend("GLib-GIO-Message: 10:00:00.000: Using the 'memory' GSettings backend.  Your settings will not be saved")).toBe(true);
    expect(usesMemoryBackend('')).toBe(false);
  });

  it('detects GNOME based desktops', () => {
    expect(isGnomeDesktop('ubuntu:GNOME')).toBe(true);
    expect(isGnomeDesktop('GNOME')).toBe(true);
    expect(isGnomeDesktop('pop:GNOME')).toBe(true);
    expect(isGnomeDesktop('KDE')).toBe(false);
    expect(isGnomeDesktop('X-Cinnamon')).toBe(false);
    expect(isGnomeDesktop(undefined)).toBeUndefined();
  });

  it('picks the matching GTK theme variant', () => {
    const installed = new Set(['Yaru', 'Yaru-dark', 'Adwaita-dark']);
    const exists = (name: string) => installed.has(name);

    expect(gtkThemeFor('Yaru', true, exists)).toBe('Yaru-dark');
    expect(gtkThemeFor('Yaru-dark', true, exists)).toBeNull();
    expect(gtkThemeFor('Yaru-dark', false, exists)).toBe('Yaru');
    expect(gtkThemeFor('Adwaita', true, exists)).toBe('Adwaita-dark');
    expect(gtkThemeFor('Adwaita-dark', false, exists)).toBe('Adwaita');
    expect(gtkThemeFor('Nordic', true, exists)).toBeNull();
    expect(gtkThemeFor('Yaru', false, exists)).toBeNull();
  });

  it('maps the appearance to color-scheme', () => {
    expect(appearanceFromColorScheme('prefer-dark')).toBe('dark');
    expect(appearanceFromColorScheme('default')).toBe('light');
    expect(appearanceFromColorScheme('prefer-light')).toBe('light');
    expect(appearanceFromColorScheme(undefined)).toBeUndefined();
    expect(colorSchemeFor('dark')).toBe('prefer-dark');
    expect(colorSchemeFor('light')).toBe('default');
  });

  it('maps Codify values to GNOME keys', () => {
    expect(MOUSE_KEYS.acceleration.read('flat')).toBe(false);
    expect(MOUSE_KEYS.acceleration.read('default')).toBe(true);
    expect(MOUSE_KEYS.acceleration.write(false)).toBe('flat');
    expect(DOCK_KEYS.autohide.read(false)).toBe(true);
    expect(DOCK_KEYS.autohide.write(true)).toBe(false);
    expect(DOCK_KEYS.position.read('LEFT')).toBe('left');
    expect(DOCK_KEYS.position.read('TOP')).toBeUndefined();
    expect(DOCK_KEYS.position.write('right')).toBe('RIGHT');
  });
});
