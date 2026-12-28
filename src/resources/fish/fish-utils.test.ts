import { describe, expect, it } from 'vitest';

import { schema } from './fish.js';
import {
  ABBREVIATIONS_HEADER,
  abbreviationsFile,
  fallbackShell,
  fishQuote,
  fishUnquote,
  isFishPath,
  isSamePlugin,
  parseAbbreviations,
  parseEtcShells,
  parseFisherList,
  parseLoginShell,
  removeFromEtcShells,
  renderAbbreviations,
} from './fish-utils.js';

describe('fish utils', () => {
  it('quotes values the way fish reads single quotes', () => {
    expect(fishQuote('git status')).toBe("'git status'");
    expect(fishQuote("it's")).toBe(String.raw`'it\'s'`);
    expect(fishQuote(String.raw`a\b`)).toBe(String.raw`'a\\b'`);
    expect(fishQuote('echo $HOME; rm -rf /')).toBe("'echo $HOME; rm -rf /'");

    for (const value of ["it's", String.raw`back\slash`, String.raw`\'`, 'plain']) {
      expect(fishUnquote(fishQuote(value))).toBe(value);
    }
  });

  it('writes and reads back the abbreviations file', () => {
    const abbreviations = { gs: 'git status', gco: 'git checkout', q: "echo 'hi' \\ there" };
    const contents = renderAbbreviations(abbreviations);

    expect(contents.split('\n')[0]).toBe(ABBREVIATIONS_HEADER);
    expect(contents).toContain("abbr --add --global gco 'git checkout'\n");
    expect(contents.indexOf('gco')).toBeLessThan(contents.indexOf(' gs '));
    expect(parseAbbreviations(contents)).toEqual(abbreviations);
  });

  it('ignores lines it did not write', () => {
    expect(parseAbbreviations('# comment\nabbr -a other thing\n\nabbr --add --global k \'kubectl\'')).toEqual({ k: 'kubectl' });
    expect(parseAbbreviations('')).toEqual({});
  });

  it('puts the abbreviations in conf.d', () => {
    expect(abbreviationsFile('/home/ada')).toBe('/home/ada/.config/fish/conf.d/codify-abbreviations.fish');
  });

  it('lists the plugins without fisher', () => {
    expect(parseFisherList('jorgebucaran/fisher\nPatrickF1/fzf.fish\njorgebucaran/autopair.fish\n\n')).toEqual([
      'PatrickF1/fzf.fish',
      'jorgebucaran/autopair.fish',
    ]);
    expect(parseFisherList('')).toEqual([]);
  });

  it('compares plugin names without case', () => {
    expect(isSamePlugin('PatrickF1/fzf.fish', 'patrickf1/fzf.fish')).toBe(true);
    expect(isSamePlugin('ilancosman/tide@v6', 'ilancosman/tide@v6')).toBe(true);
    expect(isSamePlugin('ilancosman/tide@v6', 'ilancosman/tide')).toBe(false);
  });

  it('reads the login shell on macOS and Linux', () => {
    expect(parseLoginShell('UserShell: /opt/homebrew/bin/fish\n', true)).toBe('/opt/homebrew/bin/fish');
    expect(parseLoginShell('ada:x:1000:1000:Ada,,,:/home/ada:/usr/bin/fish\n', false)).toBe('/usr/bin/fish');
    expect(parseLoginShell('', false)).toBeUndefined();
    expect(parseLoginShell('No such key: UserShell', true)).toBeUndefined();
  });

  it('knows a fish path', () => {
    expect(isFishPath('/usr/bin/fish')).toBe(true);
    expect(isFishPath('/opt/homebrew/bin/fish')).toBe(true);
    expect(isFishPath('/bin/zsh')).toBe(false);
    expect(isFishPath(undefined)).toBe(false);
  });

  it('goes back to the shell Codify started from, else the system default', () => {
    const shells = ['/bin/bash', '/bin/zsh', '/usr/bin/fish'];
    expect(fallbackShell('/bin/zsh', shells, false)).toBe('/bin/zsh');
    expect(fallbackShell('/usr/bin/fish', shells, false)).toBe('/bin/bash');
    expect(fallbackShell('/usr/bin/fish', shells, true)).toBe('/bin/zsh');
    expect(fallbackShell('/some/other/shell', shells, false)).toBe('/bin/bash');
    expect(fallbackShell(undefined, shells, true)).toBe('/bin/zsh');
  });

  it('reads and edits /etc/shells', () => {
    const contents = '# List of acceptable shells\n/bin/bash\n/bin/zsh\n/opt/homebrew/bin/fish\n';
    expect(parseEtcShells(contents)).toEqual(['/bin/bash', '/bin/zsh', '/opt/homebrew/bin/fish']);
    expect(removeFromEtcShells(contents, '/opt/homebrew/bin/fish')).toBe('# List of acceptable shells\n/bin/bash\n/bin/zsh\n');
  });

  it('validates plugin and abbreviation names', () => {
    expect(schema.safeParse({ plugins: ['jorgebucaran/nvm.fish', 'ilancosman/tide@v6'] }).success).toBe(true);
    expect(schema.safeParse({ plugins: ['foo; rm -rf ~'] }).success).toBe(false);
    expect(schema.safeParse({ abbreviations: { gco: 'git checkout' } }).success).toBe(true);
    expect(schema.safeParse({ abbreviations: { 'g co': 'git checkout' } }).success).toBe(false);
    expect(schema.safeParse({ abbreviations: { gco: 'git\ncheckout' } }).success).toBe(false);
  });
});
