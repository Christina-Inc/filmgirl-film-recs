import { describe, expect, it, vi } from "vitest";
import { fetchWithRetry, retryDelay } from "@/lib/http";

const res = (status: number, headers: Record<string, string> = {}) => new Response("{}", { status, headers });

describe("retryDelay", () => {
  it("uses Retry-After seconds when present", () => {
    expect(retryDelay(res(429, { "retry-after": "2" }), 0)).toBe(2000);
  });

  it("caps long Retry-After values", () => {
    expect(retryDelay(res(429, { "retry-after": "600" }), 0)).toBe(10_000);
  });

  it("falls back to exponential backoff", () => {
    expect(retryDelay(res(503), 0)).toBe(500);
    expect(retryDelay(res(503), 2)).toBe(2000);
    expect(retryDelay(null, 1)).toBe(1000);
  });
});

describe("fetchWithRetry", () => {
  const sleep = vi.fn(async () => {});

  it("retries 429 and 5xx, then returns the success", async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(res(429)).mockResolvedValueOnce(res(502)).mockResolvedValueOnce(res(200));
    const out = await fetchWithRetry("https://x.test", {}, { fetchFn, sleep });
    expect(out.status).toBe(200);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it("does not retry other client errors", async () => {
    const fetchFn = vi.fn().mockResolvedValue(res(404));
    const out = await fetchWithRetry("https://x.test", {}, { fetchFn, sleep });
    expect(out.status).toBe(404);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("returns the last error response once retries run out", async () => {
    const fetchFn = vi.fn().mockResolvedValue(res(503));
    const out = await fetchWithRetry("https://x.test", {}, { fetchFn, sleep, retries: 2 });
    expect(out.status).toBe(503);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it("retries network errors and rethrows the last one", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expect(fetchWithRetry("https://x.test", {}, { fetchFn, sleep, retries: 1 })).rejects.toThrow("fetch failed");
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});
