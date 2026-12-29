/**
 * Fetches for completion scripts: they fail with the address and the status when a source doesn't answer, instead of
 * parsing its error page. (scripts/run-completions.ts retries the ones worth retrying.)
 */
const HEADERS = { 'User-Agent': 'codify-completions' };

async function fetchOk(url: string, headers?: Record<string, string>): Promise<Response> {
  const response = await fetch(url, { headers: { ...HEADERS, ...headers } });
  if (!response.ok) {
    throw new Error(`${url} returned ${response.status}`);
  }

  return response;
}

export async function fetchJson<T>(url: string, headers?: Record<string, string>): Promise<T> {
  return await (await fetchOk(url, headers)).json() as T;
}

export async function fetchText(url: string, headers?: Record<string, string>): Promise<string> {
  return (await fetchOk(url, headers)).text();
}

export async function fetchBytes(url: string): Promise<Buffer> {
  return Buffer.from(await (await fetchOk(url)).arrayBuffer());
}

/** Runs a function over a list, a few at a time, keeping the order. */
export async function mapLimit<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index]);
    }
  }));

  return results;
}
