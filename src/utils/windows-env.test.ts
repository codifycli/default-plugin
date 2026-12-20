import { describe, expect, it } from 'vitest';

import {
  READ_USER_VARIABLES_SCRIPT,
  findVariable,
  fromWindowsEnvValue,
  isValidWindowsEnvValue,
  removeUserVariableScript,
  setUserVariableScript,
  toWindowsEnvValue,
} from './windows-env.js';

describe('user environment variables on Windows', () => {
  it('turns shell references into %NAME% references', () => {
    expect(toWindowsEnvValue('$HOME/.bun')).toEqual({ value: '%USERPROFILE%/.bun', expand: true });
    expect(toWindowsEnvValue('${PNPM_HOME}\\bin;$JAVA_HOME')).toEqual({ value: '%PNPM_HOME%\\bin;%JAVA_HOME%', expand: true });
    expect(toWindowsEnvValue('C:\\tools')).toEqual({ value: 'C:\\tools', expand: false });
  });

  it('reports a stored value with the config\'s spelling when it is the same', () => {
    expect(fromWindowsEnvValue('%USERPROFILE%/.bun', '$HOME/.bun')).toBe('$HOME/.bun');
    expect(fromWindowsEnvValue('%USERPROFILE%/.other', '$HOME/.bun')).toBe('%USERPROFILE%/.other');
    expect(fromWindowsEnvValue('C:\\tools')).toBe('C:\\tools');
  });

  it('finds variables without case', () => {
    expect(findVariable(new Map([['Pnpm_Home', 'x']]), 'PNPM_HOME')).toBe('x');
    expect(findVariable(new Map(), 'PNPM_HOME')).toBeUndefined();
  });

  it('rejects values with new lines', () => {
    expect(isValidWindowsEnvValue('C:\\tools')).toBe(true);
    expect(isValidWindowsEnvValue('a\nb')).toBe(false);
  });

  it('writes REG_EXPAND_SZ for values with references and broadcasts the change', () => {
    expect(setUserVariableScript('BUN_INSTALL', '$HOME/.bun')).toBe([
      'New-ItemProperty -LiteralPath \'HKCU:\\Environment\' -Name \'BUN_INSTALL\' -PropertyType ExpandString -Value \'%USERPROFILE%/.bun\' -Force | Out-Null',
      '[Environment]::SetEnvironmentVariable(\'CODIFY_ENVIRONMENT_CHANGED\', $null, \'User\')',
    ].join('\n'));
    expect(setUserVariableScript('GREETING', 'it\'s')).toContain('-PropertyType String -Value \'it\'\'s\'');
  });

  it('removes a variable', () => {
    expect(removeUserVariableScript('BUN_INSTALL')).toContain('Remove-ItemProperty -LiteralPath \'HKCU:\\Environment\' -Name \'BUN_INSTALL\' -ErrorAction SilentlyContinue');
  });

  it('reads the values without expanding them', () => {
    expect(READ_USER_VARIABLES_SCRIPT).toContain('GetValue($codifyName, \'\', \'DoNotExpandEnvironmentNames\')');
    expect(READ_USER_VARIABLES_SCRIPT).toContain('ConvertTo-Json -Compress');
  });
});
