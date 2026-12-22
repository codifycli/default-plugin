import { describe, expect, it } from 'vitest';

import {
  injectCommand,
  installCommand,
  isSamePackage,
  normalizeName,
  packageName,
  parsePipxList,
  parseVenvMetadata,
  requirementName,
  toConfigItems,
  uninstallCommand,
} from './pipx-utils.js';

const LIST_JSON = JSON.stringify({
  pipx_spec_version: '0.1',
  venvs: {
    ansible: {
      metadata: {
        main_package: { package: 'ansible', include_dependencies: true, apps: ['ansible-community'] },
        injected_packages: { argcomplete: { package: 'argcomplete' } },
        python_version: 'Python 3.12.3',
      },
    },
    'ansible-lint': {
      metadata: {
        main_package: { package: 'ansible-lint', include_dependencies: false },
        injected_packages: {},
      },
    },
    poetry: {
      metadata: {
        main_package: { package: 'poetry', include_dependencies: false },
        injected_packages: { 'poetry-plugin-export': { package: 'poetry_plugin_export' } },
      },
    },
  },
});

describe('pipx utils', () => {
  it('normalizes names like PyPI', () => {
    expect(normalizeName('Ansible_Lint')).toBe('ansible-lint');
    expect(normalizeName('zope.interface')).toBe('zope-interface');
    expect(requirementName('black==24.10.0')).toBe('black');
    expect(requirementName('httpie[socks]>=3')).toBe('httpie');
    expect(packageName({ name: 'Poetry>=2' })).toBe('poetry');
  });

  it('parses pipx list --json', () => {
    expect(parsePipxList(LIST_JSON)).toEqual([
      { name: 'ansible', includeDeps: true, inject: ['argcomplete'] },
      { name: 'ansible-lint', includeDeps: false, inject: [] },
      { name: 'poetry', includeDeps: false, inject: ['poetry-plugin-export'] },
    ]);

    // Output from an apply can start with the shell's own lines
    expect(parsePipxList(`Last login: today\n${LIST_JSON}`)).toHaveLength(3);
    expect(parsePipxList('{"pipx_spec_version": "0.1", "venvs": {}}')).toEqual([]);
    expect(parsePipxList('command not found: pipx')).toBeNull();
    expect(parsePipxList('{ broken')).toBeNull();
  });

  it('reads an environment\'s pipx_metadata.json', () => {
    expect(parseVenvMetadata('ansible', JSON.stringify({
      main_package: { package: 'ansible', include_dependencies: true },
      injected_packages: { argcomplete: { package: 'argcomplete' } },
      pipx_metadata_version: '0.5',
    }))).toEqual({ name: 'ansible', includeDeps: true, inject: ['argcomplete'] });
    expect(parseVenvMetadata('black', '{"main_package": {}}')).toEqual({ name: 'black', includeDeps: false, inject: [] });
    expect(parseVenvMetadata('broken', '')).toBeNull();
    expect(parseVenvMetadata('other', '{"something": 1}')).toBeNull();
  });

  it('writes installed packages the way the config does', () => {
    const installed = parsePipxList(LIST_JSON)!;
    expect(toConfigItems(installed, [
      { name: 'ansible', includeDeps: true, inject: ['argcomplete'] },
      'Ansible_Lint',
      'poetry',
    ])).toEqual([
      { name: 'ansible', includeDeps: true, inject: ['argcomplete'] },
      'Ansible_Lint',
      'poetry',
    ]);

    // Without a config every package is its name
    expect(toConfigItems(installed, null)).toEqual(['ansible', 'ansible-lint', 'poetry']);

    // Options that differ from the config show up
    expect(toConfigItems(installed, [{ name: 'poetry', inject: [] }])[2]).toEqual({ name: 'poetry', inject: ['poetry-plugin-export'] });
    expect(toConfigItems(installed, [{ name: 'ansible' }])[0]).toEqual({ name: 'ansible', includeDeps: true, inject: ['argcomplete'] });
  });

  it('compares packages by name and options', () => {
    expect(isSamePackage('black==24.10.0', 'black')).toBe(true);
    expect(isSamePackage('black', { name: 'black', includeDeps: true })).toBe(true);
    expect(isSamePackage({ name: 'ansible', includeDeps: true }, { name: 'ansible' })).toBe(false);
    expect(isSamePackage({ name: 'poetry', inject: ['b', 'a'] }, { name: 'poetry', inject: ['a', 'b'] })).toBe(true);
    expect(isSamePackage({ name: 'poetry', inject: ['a'] }, { name: 'poetry', inject: [] })).toBe(false);
    expect(isSamePackage('black', 'ruff')).toBe(false);
  });

  it('builds the commands', () => {
    expect(installCommand('black==24.10.0')).toBe('pipx install \'black==24.10.0\'');
    expect(installCommand({ name: 'ansible', includeDeps: true })).toBe('pipx install --include-deps \'ansible\'');
    expect(injectCommand('poetry')).toBeNull();
    expect(injectCommand({ name: 'Poetry', inject: ['poetry-plugin-export'] })).toBe('pipx inject \'poetry\' \'poetry-plugin-export\'');
    expect(uninstallCommand({ name: 'Ansible>=10' })).toBe('pipx uninstall \'ansible\'');
  });
});
