import { describe } from 'vitest';

import { testBrowser } from './browser-test.js';

describe('vivaldi resource integration tests', () => {
  testBrowser({
    type: 'vivaldi',
    app: 'Vivaldi.app',
    commands: ['vivaldi-stable', 'vivaldi'],
  });
});
