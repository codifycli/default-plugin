import { loadJetbrainsPlugins } from '../../common/plugin-completions.js';

// The most downloaded plugins that support this IDE, most downloaded first
export default async function loadPlugins() {
  return loadJetbrainsPlugins('phpstorm');
}
