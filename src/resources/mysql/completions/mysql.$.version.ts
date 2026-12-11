import { supportedBrewVersions } from '../../../utils/brew-versions.js';

// Supported releases with a Homebrew formula (mysql@<version>), newest first
export default async function loadMysqlVersions(): Promise<string[]> {
  return supportedBrewVersions('mysql', 'mysql');
}
