import { XMLParser } from "fast-xml-parser";
import { toBool, toDate, toRating, toYear, type WatchRecord } from "./types";

type RssItem = {
  guid?: string | { "#text": string };
  link?: string;
  description?: string;
  "letterboxd:filmTitle"?: string | number;
  "letterboxd:filmYear"?: string | number;
  "letterboxd:watchedDate"?: string;
  "letterboxd:rewatch"?: string;
  "letterboxd:memberRating"?: string | number;
  "letterboxd:memberLike"?: string;
  "tmdb:movieId"?: string | number;
  "tmdb:tvId"?: string | number;
};

export function letterboxdRssUrl(username: string) {
  return `https://letterboxd.com/${encodeURIComponent(username)}/rss/`;
}

/** Strips Letterboxd's description HTML down to the review text, or null if it's just a poster. */
export function reviewFromDescription(html: string | undefined): string | null {
  if (!html) return null;
  const text = html
    .replace(/<img[^>]*>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();
  if (!text || /^Watched on \w+ \w+ \d+, \d{4}\.?$/.test(text)) return null;
  if (/^This review may contain spoilers\.?$/i.test(text)) return null;
  return text;
}

/** Parses a Letterboxd member RSS feed into diary watches. List and other non-film items are skipped. */
export function parseLetterboxdRss(xml: string): WatchRecord[] {
  const parser = new XMLParser({ ignoreAttributes: true, parseTagValue: false, trimValues: true });
  const doc = parser.parse(xml);
  const raw = doc?.rss?.channel?.item;
  const items: RssItem[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const out: WatchRecord[] = [];
  for (const it of items) {
    const name = it["letterboxd:filmTitle"];
    if (name === undefined || name === "") continue;
    const movieId = parseInt(String(it["tmdb:movieId"] ?? ""), 10);
    const tvId = parseInt(String(it["tmdb:tvId"] ?? ""), 10);
    const guid = typeof it.guid === "object" ? it.guid["#text"] : it.guid;
    out.push({
      source: "letterboxd",
      externalId: guid || it.link || `${name}-${it["letterboxd:watchedDate"]}`,
      mediaType: Number.isFinite(tvId) && !Number.isFinite(movieId) ? "tv" : "movie",
      tmdbId: Number.isFinite(movieId) ? movieId : Number.isFinite(tvId) ? tvId : undefined,
      name: String(name),
      year: toYear(it["letterboxd:filmYear"]),
      rating: toRating(it["letterboxd:memberRating"]),
      liked: toBool(it["letterboxd:memberLike"]),
      watchedOn: toDate(it["letterboxd:watchedDate"]),
      rewatch: toBool(it["letterboxd:rewatch"]),
      review: reviewFromDescription(it.description),
    });
  }
  return out;
}

export async function fetchLetterboxdRss(username: string): Promise<WatchRecord[]> {
  const res = await fetch(letterboxdRssUrl(username), {
    headers: { "user-agent": "filmgirl-film-recs/1.0 (personal RSS reader)" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Letterboxd RSS → ${res.status}`);
  return parseLetterboxdRss(await res.text());
}
