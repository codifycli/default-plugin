import { parseCandidateList } from '../sdkman-utils.js';

// The JVM tools people reach for most, listed first. The rest follow in SDKMAN's own (alphabetical) order.
const POPULAR = ['java', 'gradle', 'maven', 'kotlin', 'springboot', 'scala', 'groovy', 'sbt', 'jbang', 'quarkus', 'micronaut', 'visualvm', 'ant', 'jmeter'];

export default async function loadCandidates(): Promise<string[]> {
  const response = await fetch('https://api.sdkman.io/2/candidates/all');
  if (!response.ok) {
    throw new Error(`api.sdkman.io answered ${response.status}`);
  }

  const names = parseCandidateList(await response.text());
  return [...POPULAR.filter((name) => names.includes(name)), ...names.filter((name) => !POPULAR.includes(name))];
}
