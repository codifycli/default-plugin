/**
 * Completions listed most popular first. The runner (scripts/run-completions.ts) stores the position, so an empty
 * field suggests the most used values first and search results that match equally well are ordered by it. Return a
 * plain array when the source has no meaningful order (version lists are ordered newest first by the database).
 */
export interface RankedCompletions {
  ranked: string[];
}

export function byPopularity(values: string[]): RankedCompletions {
  return { ranked: values };
}

/** Sorts names by a popularity list (most used first). Names missing from it keep their order after the ranked ones. */
export function sortByRanking(names: string[], ranking: string[]): string[] {
  const position = new Map<string, number>();
  for (const [idx, name] of ranking.entries()) {
    if (!position.has(name)) {
      position.set(name, idx);
    }
  }

  return names
    .map((name, idx) => ({ idx, name, rank: position.get(name) ?? Number.POSITIVE_INFINITY }))
    .sort((a, b) => (a.rank - b.rank) || (a.idx - b.idx))
    .map(({ name }) => name);
}
