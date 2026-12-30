const RETRY_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);
const DEFAULT_DELAYS_MS = [2000, 10_000, 30_000];
const MAX_RETRY_AFTER_MS = 60_000;

type Fetch = typeof fetch;

/**
 * A fetch for the completion scripts that tries again when the network or the server has a bad moment (connection
 * errors, 429, 5xx). The scripts read dozens of public sources every night, so one of them is nearly always having one.
 *
 * A server that keeps failing is an error naming the address and the status, instead of the "Unexpected token '<'" of
 * a script parsing an HTML error page as JSON. Other responses (404...) are returned as they are.
 */
export function retryingFetch(baseFetch: Fetch, delaysMs = DEFAULT_DELAYS_MS): Fetch {
  return async (input, init) => {
    const address = input instanceof Request ? input.url : String(input);

    for (let attempt = 0; ; attempt++) {
      let problem: string;
      let waitMs = delaysMs[attempt];
      try {
        const response = await baseFetch(input instanceof Request ? input.clone() : input, init);
        if (!RETRY_STATUSES.has(response.status)) {
          return response;
        }

        problem = `HTTP ${response.status}`;
        const retryAfter = Number(response.headers.get('retry-after'));
        if (waitMs !== undefined && retryAfter > 0) {
          waitMs = Math.min(Math.max(waitMs, retryAfter * 1000), MAX_RETRY_AFTER_MS);
        }

        await response.body?.cancel();
      } catch (error) {
        const { cause, message } = error as Error & { cause?: Error };
        problem = cause?.message ? `${message} (${cause.message})` : message;
      }

      if (waitMs === undefined) {
        throw new Error(`${address}: ${problem} after ${attempt + 1} attempts`);
      }

      await new Promise((resolve) => { setTimeout(resolve, waitMs); });
    }
  };
}
