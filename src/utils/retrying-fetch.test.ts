import { describe, expect, it, vi } from 'vitest';

import { retryingFetch } from './retrying-fetch.js';

const NO_WAIT = [0, 0];

describe('retryingFetch', () => {
  it('tries again after a server error and a dropped connection', async () => {
    const base = vi.fn()
      .mockResolvedValueOnce(new Response('<html>', { status: 503 }))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(new Response('ok'));

    const response = await retryingFetch(base, NO_WAIT)('https://example.com');
    expect(await response.text()).toBe('ok');
    expect(base).toHaveBeenCalledTimes(3);
  });

  it('names the address and the status when the server keeps failing', async () => {
    const base = vi.fn().mockImplementation(async () => new Response('<html>', { status: 429 }));
    await expect(retryingFetch(base, NO_WAIT)('https://example.com/list'))
      .rejects.toThrow('https://example.com/list: HTTP 429 after 3 attempts');
  });

  it('returns other errors without trying again', async () => {
    const base = vi.fn().mockResolvedValue(new Response('', { status: 404 }));
    expect((await retryingFetch(base, NO_WAIT)('https://example.com')).status).toBe(404);
    expect(base).toHaveBeenCalledTimes(1);
  });
});
