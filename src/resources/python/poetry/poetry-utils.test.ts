import { describe, expect, it } from 'vitest';

import {
  CONFIG_KEY_REGEX,
  PLUGIN_REGEX,
  diffConfig,
  isInstalledWithPipx,
  parseConfigValue,
  parsePlugins,
  pluginName,
} from './poetry-utils.js';

describe('poetry utils', () => {
  it('reads values poetry config prints', () => {
    expect(parseConfigValue('true\n', true)).toBe(true);
    expect(parseConfigValue('false', true)).toBe(false);
    expect(parseConfigValue('null', true)).toBeUndefined();
    expect(parseConfigValue('4', 2)).toBe(4);
    expect(parseConfigValue('4', '4')).toBe('4');
    expect(parseConfigValue('{project_name}-py{python_version}', 'x')).toBe('{project_name}-py{python_version}');
    expect(parseConfigValue('/root/.cache/pypoetry', undefined)).toBe('/root/.cache/pypoetry');
  });

  it('reads the plugins from poetry self show plugins', () => {
    const output = [
      '',
      '  - poetry-plugin-export (1.10.2) Poetry plugin to export the dependencies to various formats',
      '      1 application plugin',
      '',
      '      Dependencies',
      '        - poetry (>=2.1.0,<3.0.0)',
      '',
      '  - Poetry_Plugin_Shell (1.0.1) Poetry plugin to run subshell with virtual environment activated',
      '      1 application plugin',
    ].join('\n');
    expect(parsePlugins(output)).toEqual(['poetry-plugin-export', 'poetry-plugin-shell']);
    expect(parsePlugins('')).toEqual([]);
  });

  it('matches plugins by name', () => {
    expect(pluginName('poetry-plugin-shell>=1.0')).toBe('poetry-plugin-shell');
    expect(pluginName('Poetry_Plugin_Export')).toBe('poetry-plugin-export');
    expect(PLUGIN_REGEX.test('poetry-plugin-export')).toBe(true);
    expect(PLUGIN_REGEX.test('poetry-plugin-shell>=1.0')).toBe(true);
    expect(PLUGIN_REGEX.test('x; rm -rf ~')).toBe(false);
  });

  it('finds Poetry in pipx list --short', () => {
    expect(isInstalledWithPipx('black 24.1.0\npoetry 2.5.3\n')).toBe(true);
    expect(isInstalledWithPipx('black 24.1.0\npoetry-dynamic 1.0\n')).toBe(false);
    expect(isInstalledWithPipx('')).toBe(false);
  });

  it('checks setting names', () => {
    expect(CONFIG_KEY_REGEX.test('virtualenvs.in-project')).toBe(true);
    expect(CONFIG_KEY_REGEX.test('virtualenvs.options.always-copy')).toBe(true);
    expect(CONFIG_KEY_REGEX.test('repositories.my_repo.url')).toBe(true);
    expect(CONFIG_KEY_REGEX.test('in-project')).toBe(false);
    expect(CONFIG_KEY_REGEX.test('a.b; ls')).toBe(false);
  });

  it('works out what changed', () => {
    expect(diffConfig(
      { 'virtualenvs.in-project': true, 'installer.max-workers': 8 },
      { 'virtualenvs.in-project': true, 'installer.max-workers': 4, 'virtualenvs.create': false },
    )).toEqual({ changed: { 'installer.max-workers': 8 }, removed: ['virtualenvs.create'] });
  });
});
