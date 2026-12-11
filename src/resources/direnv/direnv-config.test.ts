import { Shell } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import {
  direnvTomlPath,
  hasHook,
  hookLine,
  readDirenvSettings,
  updateDirenvToml,
} from './direnv-config.js';

describe('direnv config helpers', () => {
  it('writes the hook for zsh and bash', () => {
    expect(hookLine(Shell.ZSH)).toBe('eval "$(direnv hook zsh)"');
    expect(hookLine(Shell.BASH)).toBe('eval "$(direnv hook bash)"');
  });

  it('finds hooks written by hand and ignores comments', () => {
    expect(hasHook('export PATH=/x:$PATH\neval "$(direnv hook zsh)"\n')).toBe(true);
    expect(hasHook('eval "$(/opt/homebrew/bin/direnv hook bash)"')).toBe(true);
    expect(hasHook('# eval "$(direnv hook zsh)"')).toBe(false);
    expect(hasHook('alias d=direnv')).toBe(false);
  });

  it('finds direnv.toml under XDG_CONFIG_HOME', () => {
    expect(direnvTomlPath({}, '/home/me')).toBe('/home/me/.config/direnv/direnv.toml');
    expect(direnvTomlPath({ XDG_CONFIG_HOME: '/cfg' }, '/home/me')).toBe('/cfg/direnv/direnv.toml');
  });

  it('reads the settings', () => {
    expect(readDirenvSettings('')).toEqual({ loadDotenv: false, trustedDirectories: [] });
    expect(readDirenvSettings('[global]\nload_dotenv = true\n\n[whitelist]\nprefix = ["/home/me/code"]\n')).toEqual({
      loadDotenv: true,
      trustedDirectories: ['/home/me/code'],
    });
  });

  it('adds settings to an empty file', () => {
    const result = updateDirenvToml('', { loadDotenv: true, addTrusted: ['~/projects'] }, '/home/me');
    expect(readDirenvSettings(result)).toEqual({ loadDotenv: true, trustedDirectories: ['/home/me/projects'] });
  });

  it('keeps keys it does not manage', () => {
    const before = '[global]\nwarn_timeout = "10s"\n\n[whitelist]\nexact = ["/etc/x/.envrc"]\nprefix = ["/srv"]\n';
    const result = updateDirenvToml(before, { loadDotenv: false, addTrusted: ['/home/me/code'] }, '/home/me');

    expect(result).toContain('warn_timeout = "10s"');
    expect(result).toContain('/etc/x/.envrc');
    expect(readDirenvSettings(result)).toEqual({ loadDotenv: false, trustedDirectories: ['/srv', '/home/me/code'] });
  });

  it('does not add a folder twice', () => {
    const before = '[whitelist]\nprefix = ["/home/me/code"]\n';
    const result = updateDirenvToml(before, { addTrusted: ['~/code/'] }, '/home/me');
    expect(readDirenvSettings(result).trustedDirectories).toEqual(['/home/me/code']);
  });

  it('removes folders and drops the empty table', () => {
    const before = '[whitelist]\nprefix = ["/home/me/code", "/srv"]\n';
    const partly = updateDirenvToml(before, { removeTrusted: ['~/code'] }, '/home/me');
    expect(readDirenvSettings(partly).trustedDirectories).toEqual(['/srv']);

    const empty = updateDirenvToml(partly, { removeTrusted: ['/srv'] }, '/home/me');
    expect(empty).not.toContain('whitelist');
  });

  it('keeps a folder that is removed and added in the same change', () => {
    const result = updateDirenvToml('', { addTrusted: ['/a'], removeTrusted: ['/a'] }, '/home/me');
    expect(readDirenvSettings(result).trustedDirectories).toEqual(['/a']);
  });
});
