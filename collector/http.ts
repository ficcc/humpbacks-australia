export type GetJson = (url: string) => Promise<unknown>;

interface Options {
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  sleep?: (ms: number) => Promise<unknown>;
  now?: () => number;
  gapMs?: number;
  tries?: number;
}

const FIRST_RETRY_MS = 2000;
const TIMEOUT_MS = 60_000;
const LONGEST_WAIT_MS = 120_000;

/**
 * Fetches JSON politely: one request at a time, a gap between requests, and growing waits when a server is busy.
 * Errors carry only the host and status, because workflow logs are public and responses hold people's names.
 */
export function makeGetJson(opts: Options = {}): GetJson {
  const { fetch: doFetch = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now, gapMs = 1100, tries = 5 } = opts;
  let lastDone = -Infinity;
  let queue: Promise<unknown> = Promise.resolve();

  async function attempt(url: string): Promise<{ data: unknown } | { problem: string; retry: boolean; waitMs: number }> {
    try {
      const res = await doFetch(url, { headers: { 'User-Agent': 'open-data-collector', Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.ok) return { data: await res.json() };
      const waitMs = (Number(res.headers.get('retry-after')) || 0) * 1000;
      if (waitMs > LONGEST_WAIT_MS) return { problem: `asked for a wait of ${Math.ceil(waitMs / 60_000)} minutes`, retry: false, waitMs };
      return { problem: `answered ${res.status}`, retry: res.status === 429 || res.status >= 500, waitMs };
    } catch {
      return { problem: 'could not be reached', retry: true, waitMs: 0 };
    }
  }

  async function run(url: string): Promise<unknown> {
    for (let i = 0; ; i++) {
      const wait = gapMs - (now() - lastDone);
      if (wait > 0) await sleep(wait);
      const result = await attempt(url);
      lastDone = now();
      if ('data' in result) return result.data;
      if (!result.retry || i + 1 >= tries) throw new Error(`${new URL(url).host} ${result.problem}`);
      await sleep(Math.max(FIRST_RETRY_MS * 2 ** i, result.waitMs));
    }
  }

  return (url) => {
    const next = queue.then(() => run(url));
    queue = next.catch(() => {});
    return next;
  };
}
