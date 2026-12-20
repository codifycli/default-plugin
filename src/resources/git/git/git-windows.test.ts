import { describe, expect, it } from 'vitest';

import { commandArg } from '../../../utils/windows-paths.js';
import { expandHome } from './git-signing-key-parameter.js';
import { gitSpawnOptions, whichGitCommand } from './git-windows.js';
import os from 'node:os';
import path from 'node:path';

describe('git on Windows', () => {
  it('reloads the Path before git commands only on Windows', () => {
    expect(gitSpawnOptions(true)).toEqual({ interactive: true });
    expect(gitSpawnOptions(false)).toBeUndefined();
  });

  it('finds git with Get-Command in PowerShell', () => {
    expect(whichGitCommand(true)).toBe('(Get-Command git -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source');
    expect(whichGitCommand(false)).toBe('which git');
  });

  it('quotes config values for PowerShell', () => {
    expect(`git config --global user.name ${commandArg('Ada O\'Neil', true)}`).toBe('git config --global user.name \'Ada O\'\'Neil\'');
  });

  it('expands ~\\ in key paths', () => {
    expect(expandHome('~\\.ssh\\id_ed25519.pub')).toBe(path.resolve(`${os.homedir()}\\.ssh\\id_ed25519.pub`));
  });
});
