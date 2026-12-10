/**
 * Versions for the completions of database servers: the release lines endoflife.date lists as supported that Homebrew
 * has a versioned formula for (postgresql@18, mysql@8.4), newest first. Codify installs those formulae on macOS.
 */
export async function supportedBrewVersions(product: string, formula: string): Promise<string[]> {
  const response = await fetch(`https://endoflife.date/api/${product}.json`);
  if (!response.ok) {
    throw new Error(`Failed to fetch the ${product} releases: ${response.status} ${await response.text()}`);
  }

  const today = new Date().toISOString().slice(0, 10);
  const cycles = (await response.json() as Array<{ cycle: string; eol: boolean | string }>)
    .filter(({ eol }) => eol === false || (typeof eol === 'string' && eol > today))
    .map(({ cycle }) => cycle);

  const available = await Promise.all(cycles.map(async (cycle) => {
    const formulaResponse = await fetch(`https://formulae.brew.sh/api/formula/${formula}@${cycle}.json`);
    return formulaResponse.ok;
  }));

  return cycles.filter((_, idx) => available[idx]);
}
