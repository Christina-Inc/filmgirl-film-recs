import { describe, expect, it } from "vitest";
import { buildTasteProfile, scoreCandidate, seedWeight, templateReason, type Candidate, type HistoryItem } from "@/lib/recs/score";

const today = new Date("2025-06-01");
const h = (p: Partial<HistoryItem>): HistoryItem => ({
  titleId: 1, name: "X", mediaType: "movie", rating: null, liked: false, lastWatched: "2025-05-01", genres: [], people: [], ...p,
});

const history = [
  h({ titleId: 1, name: "Past Lives", rating: 5, liked: true, genres: ["Drama", "Romance"], people: [{ id: 10, name: "Celine Song" }] }),
  h({ titleId: 2, name: "Aftersun", rating: 4.5, genres: ["Drama"], people: [{ id: 11, name: "Charlotte Wells" }] }),
  h({ titleId: 3, name: "Fast X", rating: 1.5, genres: ["Action"], people: [{ id: 12, name: "Louis Leterrier" }] }),
  h({ titleId: 4, name: "Heat", rating: 3.5, genres: ["Action", "Crime"], lastWatched: "2015-01-01" }),
];

describe("seedWeight", () => {
  it("only seeds from loved titles and favours recent watches", () => {
    expect(seedWeight(history[2], today)).toBe(0);
    expect(seedWeight(history[3], today)).toBe(0);
    expect(seedWeight(history[0], today)).toBeGreaterThan(seedWeight(h({ rating: 5, liked: true, lastWatched: "2018-01-01" }), today));
  });
});

describe("scoreCandidate", () => {
  const taste = buildTasteProfile(history);
  const base: Candidate = {
    key: "movie:1", tmdbId: 1, mediaType: "movie", name: "C", year: 2024, voteAverage: 7.5, voteCount: 500,
    seeds: [], friendNames: [], friendRecIds: [], friendTrack: null, onWatchlist: false, genres: [], people: [],
  };

  it("prefers genres and people the owner rates highly", () => {
    const drama = scoreCandidate({ ...base, genres: ["Drama"], people: [{ id: 10, name: "Celine Song" }] }, taste);
    const action = scoreCandidate({ ...base, genres: ["Action"], people: [{ id: 12, name: "Louis Leterrier" }] }, taste);
    expect(drama.total).toBeGreaterThan(action.total);
  });

  it("boosts friend recs more when that friend's past picks landed", () => {
    const fresh = scoreCandidate({ ...base, friendNames: ["Sam"] }, taste);
    const trusted = scoreCandidate({ ...base, friendNames: ["Sam"], friendTrack: 5 }, taste);
    const plain = scoreCandidate(base, taste);
    expect(fresh.friend).toBeGreaterThan(plain.friend);
    expect(trusted.total).toBeGreaterThan(fresh.total);
  });

  it("writes a readable fallback reason", () => {
    const reason = templateReason(
      { ...base, friendNames: ["Sam"], seeds: [{ titleId: 1, name: "Past Lives", rating: 5, weight: 2 }] },
      taste,
    );
    expect(reason).toBe("Recommended by Sam, because you loved Past Lives (★★★★★).");
  });
});
