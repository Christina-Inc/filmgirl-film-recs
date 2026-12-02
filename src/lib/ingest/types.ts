import type { MediaType, WatchSource } from "@/db/schema";

/** A watch normalized from any source, before TMDB matching. */
export type WatchRecord = {
  source: WatchSource;
  externalId: string;
  mediaType: MediaType;
  /** Present when the source gives it (Letterboxd RSS, some CSVs); otherwise matched by name + year. */
  tmdbId?: number;
  name: string;
  year: number | null;
  /** 0.5–5 stars. */
  rating: number | null;
  liked: boolean;
  /** YYYY-MM-DD */
  watchedOn: string | null;
  rewatch: boolean;
  review: string | null;
};

export type WatchlistRecord = {
  source: WatchSource;
  externalId: string;
  mediaType: MediaType;
  tmdbId?: number;
  name: string;
  year: number | null;
  addedOn: string | null;
};

export type ParsedImport = { watches: WatchRecord[]; watchlist: WatchlistRecord[] };

export function toYear(v: unknown): number | null {
  const n = parseInt(String(v ?? "").trim(), 10);
  return Number.isFinite(n) && n > 1870 && n < 2200 ? n : null;
}

export function toDate(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

export function toRating(v: unknown, scale: 5 | 10 = 5): number | null {
  const n = parseFloat(String(v ?? "").trim());
  if (!Number.isFinite(n) || n <= 0) return null;
  const stars = scale === 10 ? n / 2 : n;
  return Math.min(5, Math.max(0.5, Math.round(stars * 2) / 2));
}

export function toBool(v: unknown): boolean {
  return /^(yes|true|1|y|♥)$/i.test(String(v ?? "").trim());
}
