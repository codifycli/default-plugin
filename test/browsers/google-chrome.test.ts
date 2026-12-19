import { describe } from 'vitest';

import { testBrowser } from './browser-test.js';

describe('google-chrome resource integration tests', () => {
  testBrowser({
    type: 'google-chrome',
    app: 'Google Chrome.app',
    commands: ['google-chrome-stable', 'google-chrome'],
  });
});
