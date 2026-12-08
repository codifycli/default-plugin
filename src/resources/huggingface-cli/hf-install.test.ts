import { describe, expect, it } from 'vitest';

import { hfInstallMethod, venvFromHfPath } from './hf-install.js';

describe('venvFromHfPath', () => {
  it('finds the virtual environment of the installer', () => {
    expect(venvFromHfPath('/home/me/.hf-cli/venv/bin/hf')).toBe('/home/me/.hf-cli/venv');
  });

  it('returns undefined when hf is not in a bin folder', () => {
    expect(venvFromHfPath('/home/me/tools/hf')).toBeUndefined();
  });
});

describe('hfInstallMethod', () => {
  it('detects the official installer by its marker file', () => {
    expect(hfInstallMethod('/home/me/.hf-cli/venv/bin/hf', true)).toBe('installer');
  });

  it('detects Homebrew installs', () => {
    expect(hfInstallMethod('/opt/homebrew/Cellar/hf/1.2.0/libexec/bin/hf', false)).toBe('brew');
  });

  it('leaves other installs alone', () => {
    expect(hfInstallMethod('/home/me/project/.venv/bin/hf', false)).toBe('other');
  });
});
