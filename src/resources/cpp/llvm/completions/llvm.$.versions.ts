import { loadBrewMajors } from '../../brew-majors.js';

export default async function loadLlvmVersions(): Promise<string[]> {
  return loadBrewMajors('llvm');
}
