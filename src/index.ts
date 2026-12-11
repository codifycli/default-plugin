import { Plugin, runPlugin } from '@codifycli/plugin-core';

import { MIN_SUPPORTED_CLI_VERSION } from './min-cli-version.js';
import { createResources } from './plugin-resources.js';

runPlugin(Plugin.create(
  'default',
  createResources(),
  { minSupportedCliVersion: MIN_SUPPORTED_CLI_VERSION }
))
