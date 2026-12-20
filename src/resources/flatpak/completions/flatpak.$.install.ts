import { byPopularity, sortByRanking } from '../../../utils/completions.js';

const API = 'https://flathub.org/api/v2';

/** Every app id on Flathub, the most installed first. */
export default async function loadFlathubApps() {
  const all = await fetchJson<string[]>(`${API}/appstream`);

  const ranking: string[] = [];
  for (let page = 1; page <= 50; page++) {
    const { hits, totalPages } = await fetchJson<{ hits: { app_id: string }[]; totalPages: number }>(
      `${API}/collection/popular?page=${page}&per_page=250`,
    );
    ranking.push(...hits.map((h) => h.app_id));
    if (page >= totalPages) {
      break;
    }
  }

  return byPopularity(sortByRanking(all, ranking));
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }

  return response.json() as Promise<T>;
}
