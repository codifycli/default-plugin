import { byPopularity, RankedCompletions } from '../../../utils/completions.js';
import { fetchJson } from '../../../utils/fetch-list.js';

/** The .NET tools on NuGet, most downloaded first. */
export default async function loadDotnetTools(): Promise<RankedCompletions> {
  const { data } = await fetchJson<{ data: Array<{ id: string; totalDownloads: number }> }>(
    'https://azuresearch-usnc.nuget.org/query?packageType=dotnettool&take=1000',
  );
  return byPopularity(data.sort((a, b) => b.totalDownloads - a.totalDownloads).map((tool) => tool.id));
}
