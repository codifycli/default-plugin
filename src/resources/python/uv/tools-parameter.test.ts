import { describe, expect, it } from 'vitest';

import { parseInstalledTools } from './tools-parameter.js';

describe('uv tools', () => {
  it('reads the names of the installed tools, not their commands', () => {
    expect(parseInstalledTools('black v26.5.1\n- black\n- blackd\nruff v0.16.9\r\n- ruff\n')).toEqual(['black', 'ruff']);
    // Older versions of uv indent the commands
    expect(parseInstalledTools('ruff v0.4.4\n    - ruff\n')).toEqual(['ruff']);
  });

  it('leaves out messages', () => {
    const warning = 'warning: The `UV_NATIVE_TLS` environment variable is deprecated and will be removed in a future release.';
    expect(parseInstalledTools(`${warning}\nNo tools installed\n`)).toEqual([]);
    expect(parseInstalledTools(`${warning}\npoetry v2.4.3\n- poetry\n`)).toEqual(['poetry']);
  });
});
