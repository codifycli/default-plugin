import { describe } from 'vitest';

import { testBrowser } from './browser-test.js';

describe('brave-browser resource integration tests', () => {
  testBrowser({
    type: 'brave-browser',
    app: 'Brave Browser.app',
    commands: ['brave-browser', 'brave-browser-stable', 'brave'],
  });
});
