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

  it('is created when VS Code is not installed', () => {
    expect(plan({ extensions: ['ms-python.python'] }, null).changeSet.operation).toBe(ResourceOperation.CREATE);
  });
});
