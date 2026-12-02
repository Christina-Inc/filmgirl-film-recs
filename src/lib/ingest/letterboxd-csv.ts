import Papa from "papaparse";
import { unzipSync, strFromU8 } from "fflate";
import { toBool, toDate, toRating, toYear, type ParsedImport, type WatchRecord, type WatchlistRecord } from "./types";

type Row = Record<string, string>;

function rows(csv: string | undefined): Row[] {
  if (!csv) return [];
  return Papa.parse<Row>(csv.replace(/^﻿/, ""), { header: true, skipEmptyLines: true }).data;
}

const filmKey = (r: Row) => `${(r.Name ?? "").trim().toLowerCase()}|${toYear(r.Year) ?? ""}`;

/** Reads the CSVs out of a Letterboxd "Export your data" zip, keyed by path (e.g. "diary.csv", "likes/films.csv"). */
export function unzipLetterboxdExport(zip: Uint8Array): Record<string, string> {
  const files = unzipSync(zip, { filter: (f) => f.name.endsWith(".csv") });
  const out: Record<string, string> = {};
  for (const [path, data] of Object.entries(files)) {
    // Some exports nest everything under a top-level folder; strip it.
    const key = path.replace(/^[^/]*letterboxd[^/]*\//i, "");
    out[key] = strFromU8(data);
  }
  return out;
}

/**
 * Turns a Letterboxd export into watches + watchlist.
 * - diary.csv entries become dated watches (with review text from reviews.csv when it matches)
 * - films in ratings.csv / watched.csv that never appear in the diary become undated watches
 * - likes/films.csv marks liked films
 */
export function parseLetterboxdExport(files: Record<string, string>): ParsedImport {
  const diary = rows(files["diary.csv"]);
  const ratings = rows(files["ratings.csv"]);
  const watched = rows(files["watched.csv"]);
  const reviews = rows(files["reviews.csv"]);
  const likes = new Set(rows(files["likes/films.csv"]).map(filmKey));
  const wl = rows(files["watchlist.csv"]);

  const reviewByEntry = new Map<string, string>();
  for (const r of reviews) {
    if (r.Review?.trim()) reviewByEntry.set(`${filmKey(r)}|${toDate(r["Watched Date"]) ?? ""}`, r.Review.trim());
  }

  const watches: WatchRecord[] = [];
  const inDiary = new Set<string>();
  for (const r of diary) {
    const key = filmKey(r);
    const watchedOn = toDate(r["Watched Date"]) ?? toDate(r.Date);
    inDiary.add(key);
    watches.push({
      source: "letterboxd",
      externalId: `csv:${r["Letterboxd URI"] || `${key}|${watchedOn}`}`,
      mediaType: "movie",
      name: r.Name.trim(),
      year: toYear(r.Year),
      rating: toRating(r.Rating),
      liked: likes.has(key),
      watchedOn,
      rewatch: toBool(r.Rewatch),
      review: reviewByEntry.get(`${key}|${watchedOn ?? ""}`) ?? null,
    });
  }

  const ratingByFilm = new Map(ratings.map((r) => [filmKey(r), r]));
  const undated = new Map<string, Row>();
  for (const r of [...watched, ...ratings]) if (!inDiary.has(filmKey(r))) undated.set(filmKey(r), r);
  for (const [key, r] of undated) {
    watches.push({
      source: "letterboxd",
      externalId: `csv-film:${r["Letterboxd URI"] || key}`,
      mediaType: "movie",
      name: r.Name.trim(),
      year: toYear(r.Year),
      rating: toRating(ratingByFilm.get(key)?.Rating),
      liked: likes.has(key),
      watchedOn: null,
      rewatch: false,
      review: null,
    });
  }

  const watchlist: WatchlistRecord[] = wl.map((r) => ({
    source: "letterboxd",
    externalId: `csv-wl:${r["Letterboxd URI"] || filmKey(r)}`,
    mediaType: "movie",
    name: r.Name.trim(),
    year: toYear(r.Year),
    addedOn: toDate(r.Date),
  }));

  return { watches, watchlist };
}
