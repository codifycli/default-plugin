import { describe } from 'vitest';

import { testBrowser } from './browser-test.js';

describe('firefox resource integration tests', () => {
  testBrowser({
    type: 'firefox',
    app: 'Firefox.app',
    commands: ['firefox'],
  });
});
