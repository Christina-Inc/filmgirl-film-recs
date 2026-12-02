import { describe, expect, it, vi } from "vitest";
import { rerankWithClaude, validatePicks, type RerankInput } from "@/lib/recs/rerank";

const candidate = (id: number, name: string): RerankInput => ({
  id, name, year: 2024, mediaType: "movie", genres: ["Drama"], people: [], overview: null,
  heuristic: 1, templateReason: "", seeds: [], friends: [], onWatchlist: false,
});

describe("validatePicks", () => {
  it("drops unknown and duplicate ids and caps the count", () => {
    const out = validatePicks(
      [{ id: 1, reason: " a " }, { id: 99, reason: "b" }, { id: 1, reason: "c" }, { id: 2, reason: "d" }, { id: 3, reason: "e" }],
      new Set([1, 2, 3]),
      2,
    );
    expect(out).toEqual([{ id: 1, reason: "a" }, { id: 2, reason: "d" }]);
  });
});

describe("rerankWithClaude", () => {
  it("sends candidates to Claude and validates the parsed picks", async () => {
    const parse = vi.fn().mockResolvedValue({
      stop_reason: "end_turn",
      parsed_output: { picks: [{ id: 2, reason: "Because you loved Aftersun." }, { id: 42, reason: "made up" }] },
    });
    const client = { beta: { messages: { parse } } } as never;
    const picks = await rerankWithClaude([candidate(1, "A"), candidate(2, "B")], [], [], 5, client);
    expect(picks).toEqual([{ id: 2, reason: "Because you loved Aftersun." }]);
    const req = parse.mock.calls[0][0];
    expect(req.model).toBe("claude-opus-5-5");
    expect(req.fallbacks).toBe("default");
    expect(req.messages[0].content).toContain("id=2 | B (2024) [movie]");
  });

  it("returns null on refusal so callers fall back to heuristic order", async () => {
    const client = { beta: { messages: { parse: vi.fn().mockResolvedValue({ stop_reason: "refusal", parsed_output: null }) } } } as never;
    expect(await rerankWithClaude([candidate(1, "A")], [], [], 5, client)).toBeNull();
  });
});
