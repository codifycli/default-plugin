import { describe } from 'vitest';

import { testWorkApp } from './work-app-test.js';

describe('slack resource integration tests', () => {
  testWorkApp({ type: 'slack', app: 'Slack.app', command: 'slack', debPackage: 'slack-desktop', rpmPackage: 'slack' });
});
