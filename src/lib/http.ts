type Options = {
  retries?: number;
  timeoutMs?: number;
  /** Injected in tests so retries don't actually wait. */
  sleep?: (ms: number) => Promise<void>;
  fetchFn?: typeof fetch;
};

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const MAX_WAIT_MS = 10_000;

/** Delay before the next attempt: the server's Retry-After when it sends one, else exponential backoff. */
export function retryDelay(res: Response | null, attempt: number): number {
  const header = res?.headers.get("retry-after");
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds)) return Math.min(seconds * 1000, MAX_WAIT_MS);
    const at = Date.parse(header);
    if (!Number.isNaN(at)) return Math.min(Math.max(at - Date.now(), 0), MAX_WAIT_MS);
  }
  return Math.min(500 * 2 ** attempt, MAX_WAIT_MS);
}

/**
 * fetch with a per-attempt timeout that retries rate limits, 5xx responses and network errors.
 * Returns the last response (which may still be an error status) so callers decide how to fail.
 */
export async function fetchWithRetry(url: URL | string, init: RequestInit = {}, opts: Options = {}): Promise<Response> {
  const { retries = 3, timeoutMs = 10_000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), fetchFn = fetch } = opts;
  const signal = AbortSignal.timeout(timeoutMs);
  for (let attempt = 0; ; attempt++) {
    let res: Response | null = null;
    try {
      res = await fetchFn(url, { ...init, signal });
      if (!RETRYABLE.has(res.status) || attempt >= retries) return res;
    } catch (err) {
      if (attempt >= retries) throw err;
    }
    await sleep(retryDelay(res, attempt));
  }
}
