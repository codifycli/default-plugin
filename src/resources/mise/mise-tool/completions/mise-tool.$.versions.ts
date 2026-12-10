// Versions depend on the tool, so only the keywords every tool understands are offered (lts is Node.js only, but
// mise accepts it for a few other tools too).
export default async function loadVersions(): Promise<string[]> {
  return ['latest', 'lts'];
}
