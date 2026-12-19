import { supportedBrewVersions } from '../../../utils/brew-versions.js';

// Supported releases with a Homebrew formula (postgresql@<version>), newest first
export default async function loadPostgresVersions(): Promise<string[]> {
  return supportedBrewVersions('postgresql', 'postgresql');
}
