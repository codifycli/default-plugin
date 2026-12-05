import { Plugin, runPlugin } from '@codifycli/plugin-core';

import { createResources } from './plugin-resources.js';

export const MIN_SUPPORTED_CLI_VERSION: string | undefined = '2.1.0';

runPlugin(Plugin.create(
  'default',
  createResources(),
  { minSupportedCliVersion: MIN_SUPPORTED_CLI_VERSION }
))
