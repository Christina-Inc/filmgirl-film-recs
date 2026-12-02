import "server-only";
import { desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { dismissals, friendRecs, recommendations, titles, watches, watchlist, type RecSignals } from "@/db/schema";
import { getRelated, resolveTitle } from "@/lib/tmdb";
import { rerankWithClaude, type RerankInput } from "./rerank";
import {
  buildTasteProfile,
  preScore,
  scoreCandidate,
  seedWeight,
  templateReason,
  type Candidate,
  type HistoryItem,
} from "./score";

const MAX_SEEDS = 24;
const DETAIL_POOL = 80;
const CLAUDE_POOL = 60;
const FINAL_COUNT = 30;

export async function loadHistory(db: DB): Promise<HistoryItem[]> {
  const rows = await db
    .select({
      titleId: titles.id,
      name: titles.name,
      mediaType: titles.mediaType,
      genres: titles.genres,
      people: titles.people,
      rating: sql<number | null>`max(${watches.rating})`,
      liked: sql<boolean>`bool_or(${watches.liked})`,
      lastWatched: sql<string | null>`max(${watches.watchedOn})::text`,
    })
    .from(watches)
    .innerJoin(titles, eq(titles.id, watches.titleId))
    .groupBy(titles.id);
  return rows.map((r) => ({ ...r, rating: r.rating === null ? null : Number(r.rating) }));
}

export type GenerateResult = { batchId: string; count: number; usedClaude: boolean; seeds: number; candidates: number };

export async function generateRecommendations(db: DB): Promise<GenerateResult> {
  const history = await loadHistory(db);
  const taste = buildTasteProfile(history);

  const watchedRows = await db.select({ tmdbId: titles.tmdbId, mediaType: titles.mediaType }).from(watches).innerJoin(titles, eq(titles.id, watches.titleId));
  const dismissedRows = await db.select({ tmdbId: titles.tmdbId, mediaType: titles.mediaType }).from(dismissals).innerJoin(titles, eq(titles.id, dismissals.titleId));
  const exclude = new Set([...watchedRows, ...dismissedRows].map((r) => `${r.mediaType}:${r.tmdbId}`));

  const candidates = new Map<string, Candidate>();
  const blank = (key: string, tmdbId: number, mediaType: "movie" | "tv", name: string, year: number | null): Candidate => ({
    key, tmdbId, mediaType, name, year, voteAverage: 0, voteCount: 0,
    seeds: [], friendNames: [], friendRecIds: [], friendTrack: null, onWatchlist: false,
  });

  // 1. TMDB neighbours of the titles the owner loved, weighted toward recent watches.
  const seeds = history
    .map((h) => ({ h, w: seedWeight(h) }))
    .filter((s) => s.w > 0)
    .sort((a, b) => b.w - a.w);
  const tvSeeds = seeds.filter((s) => s.h.mediaType === "tv").slice(0, 8);
  const chosen = [...new Set([...seeds.slice(0, MAX_SEEDS - tvSeeds.length), ...tvSeeds])];
  const seedTmdb = new Map(
    (await db.select({ id: titles.id, tmdbId: titles.tmdbId }).from(titles).where(inArray(titles.id, chosen.map((s) => s.h.titleId).concat(-1)))).map((r) => [r.id, r.tmdbId]),
  );
  await Promise.all(
    chosen.map(async ({ h, w }) => {
      const tmdbId = seedTmdb.get(h.titleId);
      if (!tmdbId) return;
      const related = await getRelated(tmdbId, h.mediaType).catch(() => []);
      related.forEach((r, i) => {
        const key = `${r.mediaType}:${r.tmdbId}`;
        if (exclude.has(key)) return;
        const c = candidates.get(key) ?? blank(key, r.tmdbId, r.mediaType, r.name, r.year);
        c.voteAverage = r.voteAverage;
        c.voteCount = r.voteCount;
        // Earlier positions in TMDB's list are stronger matches.
        c.seeds.push({ titleId: h.titleId, name: h.name, rating: h.rating, weight: w * (1 - i / 40) });
        candidates.set(key, c);
      });
    }),
  );

  // 2. Approved friend recommendations, with how well each friend's past picks landed.
  const approved = await db
    .select({ id: friendRecs.id, friendName: friendRecs.friendName, note: friendRecs.note, titleId: titles.id, tmdbId: titles.tmdbId, mediaType: titles.mediaType, name: titles.name, year: titles.year, voteAverage: titles.voteAverage, voteCount: titles.voteCount })
    .from(friendRecs)
    .innerJoin(titles, eq(titles.id, friendRecs.titleId))
    .where(eq(friendRecs.status, "approved"));
  const ratingByTitle = new Map(history.map((h) => [h.titleId, h.rating]));
  const track = new Map<string, number[]>();
  for (const r of approved) {
    const rating = ratingByTitle.get(r.titleId);
    if (rating != null) {
      const k = r.friendName.trim().toLowerCase();
      track.set(k, [...(track.get(k) ?? []), rating]);
    }
  }
  const notes = new Map<string, { name: string; note: string | null }[]>();
  for (const r of approved) {
    const key = `${r.mediaType}:${r.tmdbId}`;
    if (exclude.has(key)) continue;
    const c = candidates.get(key) ?? blank(key, r.tmdbId, r.mediaType, r.name, r.year);
    c.voteAverage ||= r.voteAverage ?? 0;
    c.voteCount ||= r.voteCount ?? 0;
    c.titleId = r.titleId;
    if (!c.friendNames.some((n) => n.toLowerCase() === r.friendName.toLowerCase())) c.friendNames.push(r.friendName);
    c.friendRecIds.push(r.id);
    const ratings = c.friendNames.flatMap((n) => track.get(n.toLowerCase()) ?? []);
    c.friendTrack = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
    notes.set(key, [...(notes.get(key) ?? []), { name: r.friendName, note: r.note }]);
    candidates.set(key, c);
  }

  // 3. Watchlist.
  const wl = await db
    .select({ titleId: titles.id, tmdbId: titles.tmdbId, mediaType: titles.mediaType, name: titles.name, year: titles.year, voteAverage: titles.voteAverage, voteCount: titles.voteCount })
    .from(watchlist)
    .innerJoin(titles, eq(titles.id, watchlist.titleId));
  for (const r of wl) {
    const key = `${r.mediaType}:${r.tmdbId}`;
    if (exclude.has(key)) continue;
    const c = candidates.get(key) ?? blank(key, r.tmdbId, r.mediaType, r.name, r.year);
    c.voteAverage ||= r.voteAverage ?? 0;
    c.voteCount ||= r.voteCount ?? 0;
    c.titleId = r.titleId;
    c.onWatchlist = true;
    candidates.set(key, c);
  }

  // 4. Fetch details for the most promising, then score properly.
  const pool = [...candidates.values()].sort((a, b) => preScore(b) - preScore(a)).slice(0, DETAIL_POOL);
  await runPool(pool, 6, async (c) => {
    c.titleId = await resolveTitle(db, { tmdbId: c.tmdbId, mediaType: c.mediaType, name: c.name, year: c.year }).catch(() => c.titleId);
  });
  const withIds = pool.filter((c): c is Candidate & { titleId: number } => !!c.titleId);
  const details = new Map(
    (await db.select().from(titles).where(inArray(titles.id, withIds.map((c) => c.titleId).concat(-1)))).map((t) => [t.id, t]),
  );
  for (const c of withIds) {
    const t = details.get(c.titleId);
    c.genres = t?.genres ?? [];
    c.people = t?.people ?? [];
    if (t?.voteAverage) c.voteAverage = t.voteAverage;
    if (t?.voteCount) c.voteCount = t.voteCount;
  }
  const scored = withIds
    .map((c) => ({ c, s: scoreCandidate(c, taste) }))
    .sort((a, b) => b.s.total - a.s.total)
    .slice(0, CLAUDE_POOL);

  // 5. Claude chooses and explains; heuristic order is the fallback.
  const inputs: RerankInput[] = scored.map(({ c, s }) => ({
    id: c.titleId,
    name: c.name,
    year: c.year,
    mediaType: c.mediaType,
    genres: c.genres ?? [],
    people: (c.people ?? []).map((p) => p.name),
    overview: details.get(c.titleId)?.overview ?? null,
    heuristic: s.total,
    templateReason: templateReason(c, taste),
    seeds: [...c.seeds].sort((a, b) => b.weight - a.weight).slice(0, 3).map((x) => x.name),
    friends: notes.get(c.key) ?? [],
    onWatchlist: c.onWatchlist,
  }));
  const genreAffinity = [...taste.genreAffinity].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 12);
  const picks = inputs.length ? await rerankWithClaude(inputs, history, genreAffinity, FINAL_COUNT) : null;
  const final = picks?.length
    ? picks
    : inputs.slice(0, FINAL_COUNT).map((i) => ({ id: i.id, reason: i.templateReason }));

  // 6. Store as a new batch and drop older ones.
  const batchId = new Date().toISOString();
  const byId = new Map(scored.map(({ c, s }) => [c.titleId, { c, s }]));
  if (final.length) {
    await db.insert(recommendations).values(
      final.map((p, rank) => {
        const { c, s } = byId.get(p.id)!;
        const signals: RecSignals = {
          seeds: [...c.seeds].sort((a, b) => b.weight - a.weight).slice(0, 5).map(({ titleId, name, rating }) => ({ titleId, name, rating })),
          friendRecIds: c.friendRecIds,
          friendNames: c.friendNames,
          onWatchlist: c.onWatchlist,
          heuristic: s.total,
        };
        return { titleId: p.id, rank, score: s.total, reason: p.reason, signals, batchId };
      }),
    );
    await db.delete(recommendations).where(ne(recommendations.batchId, batchId));
  }

  return { batchId, count: final.length, usedClaude: !!picks?.length, seeds: chosen.length, candidates: candidates.size };
}

async function runPool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

export async function latestBatch(db: DB) {
  const [row] = await db.select({ batchId: recommendations.batchId, at: recommendations.generatedAt }).from(recommendations).orderBy(desc(recommendations.generatedAt)).limit(1);
  return row ?? null;
}

