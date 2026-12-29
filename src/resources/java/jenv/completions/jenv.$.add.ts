import { loadBrewMajors } from '../../../cpp/brew-majors.js';

/** The Java versions Codify can install for jenv: the ones Homebrew has. */
export default async function loadJavaMajors(): Promise<string[]> {
  return loadBrewMajors('openjdk');
}
