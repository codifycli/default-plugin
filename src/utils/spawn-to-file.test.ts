import { describe, expect, it } from 'vitest';

import { redirectToFile } from './spawn-to-file.js';

describe('redirectToFile', () => {
  it('redirects the whole command, quoting the file', () => {
    expect(redirectToFile('nvm ls-remote --no-colors', '/tmp/a b/stdout'))
      .toBe("{ nvm ls-remote --no-colors; } > '/tmp/a b/stdout'");
  });
});
