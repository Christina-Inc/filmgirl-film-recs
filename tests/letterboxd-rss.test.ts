import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseLetterboxdRss, reviewFromDescription } from "@/lib/ingest/letterboxd-rss";

const xml = readFileSync(new URL("./fixtures/letterboxd-rss.xml", import.meta.url), "utf8");

describe("parseLetterboxdRss", () => {
  const items = parseLetterboxdRss(xml);

  it("keeps diary entries and skips lists", () => {
    expect(items.map((i) => i.name)).toEqual(["Past Lives", "Heat"]);
  });

  it("reads TMDB id, rating, like, rewatch and date", () => {
    expect(items[0]).toMatchObject({
      source: "letterboxd",
      externalId: "letterboxd-review-111",
      mediaType: "movie",
      tmdbId: 666277,
      year: 2023,
      rating: 5,
      liked: true,
      rewatch: false,
      watchedOn: "2024-01-05",
      review: "Devastating & tender.",
    });
    expect(items[1]).toMatchObject({ tmdbId: 949, rating: 3.5, liked: false, rewatch: true, review: null });
  });
});

describe("reviewFromDescription", () => {
  it("drops poster-only and 'Watched on' descriptions", () => {
    expect(reviewFromDescription('<p><img src="x"/></p>')).toBeNull();
    expect(reviewFromDescription("<p>Watched on Tuesday January 2, 2024.</p>")).toBeNull();
  });
});
