import { supportedBrewVersions } from '../../../utils/brew-versions.js';

// Supported releases with a Homebrew formula (mariadb@<version>), newest first
export default async function loadMariadbVersions(): Promise<string[]> {
  return supportedBrewVersions('mariadb', 'mariadb');
}
