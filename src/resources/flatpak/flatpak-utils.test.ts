import { describe, expect, it } from 'vitest';

import { addRemoteCommand, appId, appRemote, deleteRemoteCommand, installCommands, parseColumns, uninstallCommand } from './flatpak-utils.js';

describe('flatpak utils', () => {
  it('parses tab separated columns', () => {
    const output = 'org.mozilla.firefox\tflathub\norg.gnome.Platform\tflathub\n\nbroken-line\n';
    expect(parseColumns(output, 2)).toEqual([
      ['org.mozilla.firefox', 'flathub'],
      ['org.gnome.Platform', 'flathub'],
    ]);
    expect(parseColumns('', 2)).toEqual([]);
  });

  it('reads app ids and remotes', () => {
    expect(appId('org.gimp.GIMP')).toBe('org.gimp.GIMP');
    expect(appRemote('org.gimp.GIMP')).toBe('flathub');
    expect(appId({ id: 'org.gnome.Epiphany.Devel', remote: 'gnome-nightly' })).toBe('org.gnome.Epiphany.Devel');
    expect(appRemote({ id: 'org.gnome.Epiphany.Devel', remote: 'gnome-nightly' })).toBe('gnome-nightly');
  });

  it('groups installs by remote', () => {
    expect(installCommands([
      'org.mozilla.firefox',
      { id: 'org.gnome.Epiphany.Devel', remote: 'gnome-nightly' },
      { id: 'com.spotify.Client' },
    ], false)).toEqual([
      "flatpak install --system --noninteractive -y 'flathub' 'org.mozilla.firefox' 'com.spotify.Client'",
      "flatpak install --system --noninteractive -y 'gnome-nightly' 'org.gnome.Epiphany.Devel'",
    ]);
  });

  it('builds the other commands for the right installation', () => {
    expect(uninstallCommand(['org.videolan.VLC'], true)).toBe("flatpak uninstall --user --noninteractive -y 'org.videolan.VLC'");
    expect(addRemoteCommand({ name: 'flathub', url: 'https://dl.flathub.org/repo/flathub.flatpakrepo' }, false))
      .toBe("flatpak remote-add --system --if-not-exists 'flathub' 'https://dl.flathub.org/repo/flathub.flatpakrepo'");
    expect(deleteRemoteCommand('gnome-nightly', true)).toBe("flatpak remote-delete --user 'gnome-nightly'");
  });
});
