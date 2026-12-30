import { describe, expect, it } from 'vitest';

import { isValidPowerShellAliasValue, parsePowerShellAliases, powerShellAliasLine } from './alias-powershell.js';

describe('aliases in PowerShell profiles', () => {
  it('writes a function that passes its arguments on, after removing a built in alias', () => {
    expect(powerShellAliasLine('gc', 'git commit -m'))
      .toBe('Remove-Item -LiteralPath \'Alias:gc\' -Force -ErrorAction SilentlyContinue; function gc { git commit -m @args }');
  });

  it('reads back what it writes', () => {
    const profile = [
      '# my profile',
      'Set-PSReadLineOption -EditMode Emacs',
      powerShellAliasLine('gs', 'git status'),
      powerShellAliasLine('psg', 'Get-Process | Where-Object { $_.Name -like "*node*" }'),
      'function other { Write-Host hi }',
      '',
    ].join('\r\n');

    expect(parsePowerShellAliases(profile)).toEqual([
      { alias: 'gs', value: 'git status' },
      { alias: 'psg', value: 'Get-Process | Where-Object { $_.Name -like "*node*" }' },
    ]);
  });

  it('keeps the last definition', () => {
    const profile = `${powerShellAliasLine('gs', 'git status')}\n${powerShellAliasLine('gs', 'git status -sb')}\n`;
    expect(parsePowerShellAliases(profile)).toEqual([{ alias: 'gs', value: 'git status -sb' }]);
  });

  it('rejects values on several lines', () => {
    expect(isValidPowerShellAliasValue('git status')).toBe(true);
    expect(isValidPowerShellAliasValue('cd ~\nls')).toBe(false);
  });
});
