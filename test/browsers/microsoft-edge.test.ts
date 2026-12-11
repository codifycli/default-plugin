import { describe } from 'vitest';

import { testBrowser } from './browser-test.js';

describe('microsoft-edge resource integration tests', () => {
  testBrowser({
    type: 'microsoft-edge',
    app: 'Microsoft Edge.app',
    commands: ['microsoft-edge-stable', 'microsoft-edge'],
    linuxX64Only: true,
  });
});
