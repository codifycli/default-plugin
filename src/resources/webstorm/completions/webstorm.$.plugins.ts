import { loadJetbrainsPlugins } from '../../jetbrains/common/plugin-completions.js';

// The most downloaded plugins that support this IDE, most downloaded first
export default async function loadPlugins() {
  return loadJetbrainsPlugins('webstorm');
}
