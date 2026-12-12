import { describe, expect, it } from 'vitest';

import { HOSTNAME_REGEX, linuxOnlySettings, macZipUrl, parseBackendState, parseJsonObject, parsePrefs, setFlags } from './tailscale-utils.js';

const PREFS = `{
  "ControlURL": "https://controlplane.tailscale.com",
  "RouteAll": true,
  "ExitNodeID": "",
  "CorpDNS": true,
  "RunSSH": false,
  "WantRunning": true,
  "LoggedOut": false,
  "ShieldsUp": false,
  "Hostname": "work-laptop",
  "OperatorUser": "ada"
}`;

describe('tailscale utils', () => {
  it('reads the managed settings from tailscale debug prefs', () => {
    expect(parsePrefs(PREFS, 'ada')).toEqual({
      hostname: 'work-laptop',
      acceptRoutes: true,
      ssh: false,
      operator: true,
    });
  });

  it('reports an empty hostname and another operator', () => {
    const prefs = PREFS.replace('"work-laptop"', '""');
    expect(parsePrefs(prefs, 'grace')).toMatchObject({ hostname: '', operator: false });
  });

  it('ignores lines printed around the JSON', () => {
    expect(parseJsonObject(`Welcome back\n${PREFS}\n`)).toMatchObject({ Hostname: 'work-laptop' });
    expect(parsePrefs('failed to connect to local Tailscale daemon', 'ada')).toBeNull();
  });

  it('reads the backend state from tailscale status --json', () => {
    expect(parseBackendState('{"Version":"1.90.0","BackendState":"Running","Self":{}}')).toBe('Running');
    expect(parseBackendState('{"BackendState":"NeedsLogin"}')).toBe('NeedsLogin');
    expect(parseBackendState('')).toBeUndefined();
  });

  it('builds tailscale set flags for the given settings only', () => {
    expect(setFlags({}, 'ada')).toEqual([]);
    expect(setFlags({ hostname: 'home-server', acceptRoutes: false, ssh: true, operator: true }, 'ada')).toEqual([
      "--hostname='home-server'",
      '--accept-routes=false',
      '--ssh=true',
      "--operator='ada'",
    ]);
    expect(setFlags({ hostname: '', operator: false }, 'ada')).toEqual(["--hostname=''", "--operator=''"]);
  });

  it('finds settings that only work on Linux', () => {
    expect(linuxOnlySettings({ ssh: true, operator: false, acceptRoutes: true })).toEqual(['ssh']);
    expect(linuxOnlySettings({ hostname: 'x' })).toEqual([]);
  });

  it('finds the newest macOS zip on the stable track page', () => {
    const html = '<a href="Tailscale-1.104.2-macos.zip">Tailscale-1.104.2-macos.zip</a>\n'
      + '<a href="Tailscale-1.106.5-macos.zip">Tailscale-1.106.5-macos.zip</a>\n'
      + '<a href="Tailscale-1.106.5-macos.pkg">Tailscale-1.106.5-macos.pkg</a>';
    expect(macZipUrl(html)).toBe('https://pkgs.tailscale.com/stable/Tailscale-1.106.5-macos.zip');
    expect(macZipUrl('<html>no packages</html>')).toBeUndefined();
  });

  it('accepts DNS style host names only', () => {
    expect(HOSTNAME_REGEX.test('work-laptop')).toBe(true);
    expect(HOSTNAME_REGEX.test('')).toBe(true);
    expect(HOSTNAME_REGEX.test('-laptop')).toBe(false);
    expect(HOSTNAME_REGEX.test('my laptop')).toBe(false);
    expect(HOSTNAME_REGEX.test('a'.repeat(64))).toBe(false);
  });
});
