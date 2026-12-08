import { ParsedResourceSettings, Plan } from '@codifycli/plugin-core';
import { ResourceOperation } from '@codifycli/schemas';
import { describe, expect, it } from 'vitest';

import { VscodeExtensionsConfig, VscodeExtensionsResource } from './vscode-extensions.js';

describe('vscode-extensions plan', () => {
  const settings = new ParsedResourceSettings<VscodeExtensionsConfig>(new VscodeExtensionsResource().getSettings());

  function plan(desired: Partial<VscodeExtensionsConfig>, installed: string[] | null) {
    return Plan.calculate({
      desired: { directory: '/Applications', ...desired },
      currentArray: installed ? [{ extensions: installed }] : null,
      state: null,
      core: { type: 'vscode-extensions', name: 'python' },
      settings,
      isStateful: false,
    });
  }

  it('has nothing to do once its extensions are installed next to others', () => {
    const result = plan({ extensions: ['ms-python.python'] }, ['golang.go', 'ms-python.debugpy', 'ms-python.python']);
    expect(result.changeSet.operation).toBe(ResourceOperation.NOOP);
  });

  it('installs only the missing extensions when VS Code is installed', () => {
    const result = plan({ extensions: ['ms-python.python', 'charliermarsh.ruff'] }, ['ms-python.python']);
    expect(result.changeSet.operation).toBe(ResourceOperation.MODIFY);
  });

  function destroyPlan(installed: string[]) {
    return Plan.calculate({
      desired: null,
      currentArray: [{ extensions: installed }],
      state: { directory: '/Applications', extensions: ['golang.go'] },
      core: { type: 'vscode-extensions', name: 'go' },
      settings,
      isStateful: true,
    });
  }

  it('is destroyed by removing its extensions, and is done once they are gone', () => {
    const result = destroyPlan(['golang.go', 'ms-python.python']);
    expect(result.changeSet.operation).toBe(ResourceOperation.MODIFY);
    expect(result.changeSet.parameterChanges.find((c) => c.name === 'extensions')).toMatchObject({
      operation: 'remove',
      previousValue: ['golang.go'],
    });

    // VS Code is still installed after the destroy, with other extensions
    expect(destroyPlan(['ms-python.python']).changeSet.operation).toBe(ResourceOperation.NOOP);
  });

  it('is created when VS Code is not installed', () => {
    expect(plan({ extensions: ['ms-python.python'] }, null).changeSet.operation).toBe(ResourceOperation.CREATE);
  });
});
