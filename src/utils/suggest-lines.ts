import { getPty, SpawnStatus } from '@codifycli/plugin-core';

/**
 * Suggestions from a command that prints one value per line (ex: aws configure list-profiles), the ones starting with
 * what's typed first. None when the command fails, ex: the tool isn't installed yet.
 */
export async function suggestLines(command: string, query: string): Promise<string[]> {
  const { data, status } = await getPty().spawnSafe(command);
  return status === SpawnStatus.ERROR ? [] : matchingLines(data, query);
}

export function matchingLines(output: string, query: string): string[] {
  const typed = query.toLowerCase();
  const lines = [...new Set(output.split('\n').map((line) => line.trim()).filter(Boolean))]
    .filter((line) => line.toLowerCase().includes(typed));
  return [
    ...lines.filter((line) => line.toLowerCase().startsWith(typed)),
    ...lines.filter((line) => !line.toLowerCase().startsWith(typed)),
  ];
}
