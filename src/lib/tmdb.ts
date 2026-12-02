import "server-only";
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { titles, type MediaType, type Person, type Provider } from "@/db/schema";

// TMDB_BASE_URL lets local end-to-end tests point at a mock server.
const BASE = process.env.TMDB_BASE_URL ?? "https://api.themoviedb.org/3";

const REGION = process.env.TMDB_REGION ?? "US";
const DETAILS_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export class TmdbConfigError extends Error {}

async function tmdb<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new TmdbConfigError("TMDB_API_KEY is not set");
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  const headers: Record<string, string> = { accept: "application/json" };
  // v4 "API Read Access Token" (a JWT) goes in the header; a v3 key goes in the query.
  if (key.startsWith("ey")) headers.authorization = `Bearer ${key}`;
  else url.searchParams.set("api_key", key);

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers, cache: "no-store" });
    if (res.status === 429 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) throw new Error(`TMDB ${path} → ${res.status}`);
    return (await res.json()) as T;
  }
}

export type SearchHit = {
  tmdbId: number;
  mediaType: MediaType;
  name: string;
  year: number | null;
  posterPath: string | null;
  overview: string;
  popularity: number;
};

type RawResult = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  overview?: string;
  popularity?: number;
  vote_average?: number;
  vote_count?: number;
  genre_ids?: number[];
};

function yearOf(d?: string) {
  const y = d ? parseInt(d.slice(0, 4), 10) : NaN;
  return Number.isFinite(y) ? y : null;
}

function toHit(r: RawResult, mediaType: MediaType): SearchHit {
  return {
    tmdbId: r.id,
    mediaType,
    name: (mediaType === "movie" ? r.title : r.name) ?? r.title ?? r.name ?? "Untitled",
    year: yearOf(mediaType === "movie" ? r.release_date : r.first_air_date),
    posterPath: r.poster_path ?? null,
    overview: r.overview ?? "",
    popularity: r.popularity ?? 0,
  };
}

export async function searchMulti(query: string): Promise<SearchHit[]> {
  const data = await tmdb<{ results: RawResult[] }>("/search/multi", { query, include_adult: "false" });
  return data.results
    .filter((r) => r.media_type === "movie" || r.media_type === "tv")
    .map((r) => toHit(r, r.media_type as MediaType))
    .slice(0, 10);
}

/** Best TMDB match for a title + year from an export file. */
export async function findByNameYear(name: string, year: number | null, mediaType: MediaType) {
  const path = mediaType === "movie" ? "/search/movie" : "/search/tv";
  const yearParam = mediaType === "movie" ? "year" : "first_air_date_year";
  let data = await tmdb<{ results: RawResult[] }>(path, { query: name, [yearParam]: year ?? undefined });
  // Release years drift by one between Letterboxd and TMDB; retry without the year.
  if (!data.results.length && year) data = await tmdb<{ results: RawResult[] }>(path, { query: name });
  if (!data.results.length) return null;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const scored = data.results.map((r) => {
    const hit = toHit(r, mediaType);
    let s = hit.popularity / 100;
    if (norm(hit.name) === norm(name)) s += 10;
    if (year && hit.year === year) s += 5;
    else if (year && hit.year && Math.abs(hit.year - year) === 1) s += 2;
    return { hit, s };
  });
  scored.sort((a, b) => b.s - a.s);
  return scored[0].hit;
}

type Details = {
  id: number;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  overview?: string;
  poster_path?: string | null;
  genres?: { id: number; name: string }[];
  runtime?: number | null;
  episode_run_time?: number[];
  number_of_seasons?: number;
  vote_average?: number;
  vote_count?: number;
  created_by?: { id: number; name: string }[];
  credits?: { crew?: { id: number; name: string; job: string }[] };
  "watch/providers"?: {
    results?: Record<string, { flatrate?: { provider_id: number; provider_name: string; logo_path: string | null }[] }>;
  };
};

async function getDetails(tmdbId: number, mediaType: MediaType) {
  const d = await tmdb<Details>(`/${mediaType}/${tmdbId}`, {
    append_to_response: mediaType === "movie" ? "credits,watch/providers" : "watch/providers",
  });
  const people: Person[] =
    mediaType === "movie"
      ? (d.credits?.crew ?? []).filter((c) => c.job === "Director").map((c) => ({ id: c.id, name: c.name }))
      : (d.created_by ?? []).map((c) => ({ id: c.id, name: c.name }));
  const providers: Provider[] = (d["watch/providers"]?.results?.[REGION]?.flatrate ?? []).map((p) => ({
    id: p.provider_id,
    name: p.provider_name,
    logo: p.logo_path,
  }));
  return {
    name: (mediaType === "movie" ? d.title : d.name) ?? "Untitled",
    year: yearOf(mediaType === "movie" ? d.release_date : d.first_air_date),
    overview: d.overview ?? null,
    posterPath: d.poster_path ?? null,
    genres: (d.genres ?? []).map((g) => g.name),
    people,
    runtime: mediaType === "movie" ? (d.runtime ?? null) : (d.episode_run_time?.[0] ?? null),
    seasons: d.number_of_seasons ?? null,
    voteAverage: d.vote_average ?? null,
    voteCount: d.vote_count ?? null,
    providers,
  };
}

/**
 * Returns the local titles.id for a TMDB title, creating the row and fetching
 * full details (genres, directors/creators, providers) when missing or stale.
 */
export async function resolveTitle(
  db: DB,
  ref: { tmdbId: number; mediaType: MediaType; name?: string; year?: number | null; posterPath?: string | null },
  opts: { refresh?: boolean } = {},
): Promise<number> {
  const [existing] = await db
    .select({ id: titles.id, fetched: titles.detailsFetchedAt })
    .from(titles)
    .where(and(eq(titles.tmdbId, ref.tmdbId), eq(titles.mediaType, ref.mediaType)));

  const stale = !existing?.fetched || Date.now() - existing.fetched.getTime() > DETAILS_TTL_MS;
  if (existing && !(stale && opts.refresh !== false)) return existing.id;

  let details: Awaited<ReturnType<typeof getDetails>> | null = null;
  try {
    details = await getDetails(ref.tmdbId, ref.mediaType);
  } catch (e) {
    if (existing) return existing.id;
    if (e instanceof TmdbConfigError) throw e;
  }

  const values = {
    tmdbId: ref.tmdbId,
    mediaType: ref.mediaType,
    name: details?.name ?? ref.name ?? "Untitled",
    year: details?.year ?? ref.year ?? null,
    posterPath: details?.posterPath ?? ref.posterPath ?? null,
    ...(details ? { ...details, detailsFetchedAt: new Date() } : {}),
  };
  const [row] = await db
    .insert(titles)
    .values(values)
    .onConflictDoUpdate({ target: [titles.tmdbId, titles.mediaType], set: values })
    .returning({ id: titles.id });
  return row.id;
}

export type RelatedHit = SearchHit & { voteAverage: number; voteCount: number };

/** TMDB /recommendations + /similar for one seed, merged and de-duplicated. */
export async function getRelated(tmdbId: number, mediaType: MediaType): Promise<RelatedHit[]> {
  const [recs, similar] = await Promise.all([
    tmdb<{ results: RawResult[] }>(`/${mediaType}/${tmdbId}/recommendations`).catch(() => ({ results: [] })),
    tmdb<{ results: RawResult[] }>(`/${mediaType}/${tmdbId}/similar`).catch(() => ({ results: [] })),
  ]);
  const seen = new Set<number>();
  const out: RelatedHit[] = [];
  // Recommendations first: TMDB's similar list is keyword-based and noisier.
  for (const r of [...recs.results.slice(0, 15), ...similar.results.slice(0, 8)]) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    out.push({ ...toHit(r, mediaType), voteAverage: r.vote_average ?? 0, voteCount: r.vote_count ?? 0 });
  }
  return out;
}
