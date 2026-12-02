import Papa from "papaparse";
import { toBool, toDate, toRating, toYear, type WatchRecord } from "./types";

/*
 * Serializd has no public API and its site sits behind a Cloudflare bot challenge,
 * so automated sync isn't possible. Instead this accepts either:
 *   1. A CSV with a header row (Serializd export, a spreadsheet you keep, etc.).
 *      Column names are matched loosely: show/title/name, year, season, rating,
 *      date/watched, review, liked, tmdb id.
 *   2. Pasted lines like:  Severance (2022) S2 - 4.5 - 2025-03-21
 * Ratings above 5 are treated as a 10-point scale.
 */

const ALIASES: Record<string, string[]> = {
  name: ["show", "show name", "showname", "title", "name", "series"],
  year: ["year", "first air year", "release year"],
  season: ["season", "season number", "seasonnumber"],
  rating: ["rating", "score", "stars"],
  date: ["date", "watched", "watched date", "watched on", "diary date", "logged", "date added", "backdate"],
  review: ["review", "review text", "reviewtext", "notes"],
  liked: ["liked", "like", "is liked", "favorite"],
  tmdb: ["tmdb", "tmdb id", "tmdbid", "showid", "show id"],
};

function pick(row: Record<string, string>, field: keyof typeof ALIASES) {
  for (const [k, v] of Object.entries(row)) {
    if (ALIASES[field].includes(k.trim().toLowerCase().replace(/_/g, " "))) return v;
  }
  return undefined;
}

function externalId(name: string, season: string | undefined, date: string | null) {
  return `serializd:${name.toLowerCase()}|s${season ?? ""}|${date ?? ""}`;
}

function parseCsv(text: string): WatchRecord[] {
  const data = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), {
    header: true,
    skipEmptyLines: true,
  }).data;
  const rawRatings = data.map((r) => parseFloat(pick(r, "rating") ?? "")).filter(Number.isFinite);
  const scale: 5 | 10 = rawRatings.some((n) => n > 5) ? 10 : 5;
  const out: WatchRecord[] = [];
  for (const r of data) {
    const name = pick(r, "name")?.trim();
    if (!name) continue;
    const season = pick(r, "season")?.trim() || undefined;
    const watchedOn = toDate(pick(r, "date"));
    const tmdb = parseInt(pick(r, "tmdb") ?? "", 10);
    out.push({
      source: "serializd",
      externalId: externalId(name, season, watchedOn),
      mediaType: "tv",
      tmdbId: Number.isFinite(tmdb) ? tmdb : undefined,
      name,
      year: toYear(pick(r, "year")),
      rating: toRating(pick(r, "rating"), scale),
      liked: toBool(pick(r, "liked")),
      watchedOn,
      rewatch: false,
      review: pick(r, "review")?.trim() || null,
    });
  }
  return out;
}

const LINE = /^(?<name>.+?)(?:\s*\((?<year>\d{4})\))?(?:\s+S(?:eason\s*)?(?<season>\d+))?(?:\s*[-–—|]\s*(?<rating>\d+(?:\.\d)?)(?:\s*\/\s*(?<outOf>5|10))?)?(?:\s*[-–—|]\s*(?<date>\d{4}-\d{2}-\d{2}))?\s*$/i;

function parseLines(text: string): WatchRecord[] {
  const out: WatchRecord[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = LINE.exec(line);
    if (!m?.groups) continue;
    const { name, year, season, rating, outOf, date } = m.groups;
    const scale: 5 | 10 = outOf === "10" || (rating && parseFloat(rating) > 5) ? 10 : 5;
    const watchedOn = toDate(date);
    out.push({
      source: "serializd",
      externalId: externalId(name.trim(), season, watchedOn),
      mediaType: "tv",
      name: name.trim(),
      year: toYear(year),
      rating: toRating(rating, scale),
      liked: false,
      watchedOn,
      rewatch: false,
      review: null,
    });
  }
  return out;
}

export function parseSerializdImport(text: string): WatchRecord[] {
  const firstLine = text.replace(/^﻿/, "").split(/\r?\n/, 1)[0].toLowerCase();
  const looksLikeCsv = firstLine.includes(",") && ALIASES.name.some((a) => firstLine.includes(a));
  return looksLikeCsv ? parseCsv(text) : parseLines(text);
}
