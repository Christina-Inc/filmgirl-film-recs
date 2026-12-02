import { describe, expect, it } from "vitest";
import { parseSerializdImport } from "@/lib/ingest/serializd";

describe("parseSerializdImport", () => {
  it("parses a CSV with loose headers and a 10-point scale", () => {
    const csv = `Show Name,Season,Rating,Watched Date,Review Text,TMDB ID
Severance,2,9,2025-03-21,"So good",95396
The Bear,3,6,2024-07-01,,`;
    const out = parseSerializdImport(csv);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ name: "Severance", rating: 4.5, watchedOn: "2025-03-21", review: "So good", tmdbId: 95396, mediaType: "tv" });
    expect(out[1]).toMatchObject({ name: "The Bear", rating: 3, review: null, tmdbId: undefined });
  });

  it("parses pasted lines", () => {
    const out = parseSerializdImport(`Severance (2022) S2 - 4.5 - 2025-03-21
The Bear S3 - 7/10
# comment
Slow Horses`);
    expect(out.map((r) => [r.name, r.year, r.rating, r.watchedOn])).toEqual([
      ["Severance", 2022, 4.5, "2025-03-21"],
      ["The Bear", null, 3.5, null],
      ["Slow Horses", null, null, null],
    ]);
    expect(new Set(out.map((r) => r.externalId)).size).toBe(3);
  });
});
