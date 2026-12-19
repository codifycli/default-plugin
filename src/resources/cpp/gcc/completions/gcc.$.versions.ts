import { loadBrewMajors } from '../../brew-majors.js';

export default async function loadGccVersions(): Promise<string[]> {
  return loadBrewMajors('gcc');
}
