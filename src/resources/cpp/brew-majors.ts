/**
 * The major versions Homebrew packages for a compiler, newest first: its current version plus the versioned formulae
 * (gcc@14, llvm@18). Linux distributions package roughly the same range, so this serves both.
 */
export async function loadBrewMajors(formula: string): Promise<string[]> {
  const response = await fetch(`https://formulae.brew.sh/api/formula/${formula}.json`);
  if (!response.ok) {
    throw new Error(`Unable to fetch the ${formula} formula: ${response.status}`);
  }

  const data = await response.json() as { versioned_formulae?: string[]; versions?: { stable?: string } };
  return brewMajors(formula, data.versions?.stable, data.versioned_formulae ?? []);
}

export function brewMajors(formula: string, stable: string | undefined, versionedFormulae: string[]): string[] {
  const majors = versionedFormulae
    .map((name) => name.match(new RegExp(`^${formula}@(\\d+)$`))?.[1])
    .filter((major): major is string => major !== undefined);

  const current = stable?.split('.')[0];
  if (current && /^\d+$/.test(current)) {
    majors.push(current);
  }

  return [...new Set(majors)].sort((a, b) => Number(b) - Number(a));
}
