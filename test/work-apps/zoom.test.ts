import { describe } from 'vitest';

import { testWorkApp } from './work-app-test.js';

describe('zoom resource integration tests', () => {
  testWorkApp({ type: 'zoom', app: 'zoom.us.app', command: 'zoom', debPackage: 'zoom', rpmPackage: 'zoom' });
});
