import { describe, expect, it } from 'vitest';

import { parseInstalledPythonVersions } from './python-versions-parameter.js';

describe('uv Python versions', () => {
  it('returns a version once, whatever the number of links to it', () => {
    expect(parseInstalledPythonVersions([
      'cpython-3.13.18-linux-x86_64-gnu    /usr/local/bin/python3.13 -> /opt/python/bin/python3.13',
      'cpython-3.13.18-linux-x86_64-gnu    /usr/local/bin/python3 -> /opt/python/bin/python3.13',
      'cpython-3.12.3-linux-x86_64-gnu     /usr/bin/python3.12',
    ].join('\n'))).toEqual(['3.13.18', '3.12.3']);
  });
});
