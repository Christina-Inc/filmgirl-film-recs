import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parseLetterboxdExport, unzipLetterboxdExport } from "@/lib/ingest/letterboxd-csv";

const files = {
  "diary.csv": `Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date
2024-01-06,Past Lives,2023,https://boxd.it/aaa,5,,,2024-01-05
2024-01-03,Heat,1995,https://boxd.it/bbb,3.5,Yes,,2024-01-02`,
  "ratings.csv": `Date,Name,Year,Letterboxd URI,Rating
2024-01-06,Past Lives,2023,https://boxd.it/x1,5
2020-05-01,"Crouching Tiger, Hidden Dragon",2000,https://boxd.it/x2,4.5`,
  "watched.csv": `Date,Name,Year,Letterboxd URI
2019-01-01,Paddington 2,2017,https://boxd.it/x3`,
  "reviews.csv": `Date,Name,Year,Letterboxd URI,Rating,Rewatch,Review,Tags,Watched Date
2024-01-06,Past Lives,2023,https://boxd.it/aaa,5,,"Devastating, tender.",,2024-01-05`,
  "likes/films.csv": `Date,Name,Year,Letterboxd URI
2024-01-06,Past Lives,2023,https://boxd.it/x1`,
  "watchlist.csv": `Date,Name,Year,Letterboxd URI
2024-02-01,Perfect Days,2023,https://boxd.it/x4`,
};

describe("parseLetterboxdExport", () => {
  const { watches, watchlist } = parseLetterboxdExport(files);

  it("turns diary rows into dated watches with reviews and likes", () => {
    const pl = watches.find((w) => w.name === "Past Lives")!;
    expect(pl).toMatchObject({ watchedOn: "2024-01-05", rating: 5, liked: true, review: "Devastating, tender." });
    expect(watches.find((w) => w.name === "Heat")).toMatchObject({ rewatch: true, rating: 3.5 });
  });

  it("adds undated watches only for films missing from the diary", () => {
    const undated = watches.filter((w) => w.watchedOn === null).map((w) => [w.name, w.rating]);
    expect(undated).toEqual(
      expect.arrayContaining([
        ["Paddington 2", null],
        ["Crouching Tiger, Hidden Dragon", 4.5],
      ]),
    );
    expect(watches.filter((w) => w.name === "Past Lives")).toHaveLength(1);
  });

  it("reads the watchlist", () => {
    expect(watchlist).toEqual([expect.objectContaining({ name: "Perfect Days", year: 2023, addedOn: "2024-02-01" })]);
  });
});

describe("unzipLetterboxdExport", () => {
  it("reads CSVs from a zip, including a nested folder", () => {
    const zip = zipSync({
      "letterboxd-sample-2024-01-01/diary.csv": strToU8(files["diary.csv"]),
      "letterboxd-sample-2024-01-01/likes/films.csv": strToU8(files["likes/films.csv"]),
      "letterboxd-sample-2024-01-01/profile.txt": strToU8("x"),
    });
    const out = unzipLetterboxdExport(zip);
    expect(Object.keys(out).sort()).toEqual(["diary.csv", "likes/films.csv"]);
  });
});
