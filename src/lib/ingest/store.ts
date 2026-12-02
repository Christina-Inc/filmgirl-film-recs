import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { syncRuns, watches, watchlist, type MediaType } from "@/db/schema";
import { findByNameYear, resolveTitle, TmdbConfigError } from "@/lib/tmdb";
import type { ParsedImport, WatchRecord, WatchlistRecord } from "./types";

export type ImportResult = { runId: number; added: number; skipped: number; unmatched: string[]; error?: string };

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]);
    }),
  );
}

/**
 * Matches every record to a TMDB title, then writes watches and watchlist rows.
 * Re-importing is safe: rows dedupe on (source, external_id), and Letterboxd
 * entries also dedupe on (title, watched date) so RSS and CSV copies of the same
 * diary entry don't double up.
 */
export async function importRecords(db: DB, label: string, data: ParsedImport): Promise<ImportResult> {
  const [run] = await db.insert(syncRuns).values({ source: label }).returning({ id: syncRuns.id });
  let added = 0;
  let skipped = 0;
  const unmatched: string[] = [];
  const titleCache = new Map<string, Promise<number | null>>();

  const titleFor = (r: WatchRecord | WatchlistRecord) => {
    const key = r.tmdbId ? `${r.mediaType}:${r.tmdbId}` : `${r.mediaType}|${r.name.toLowerCase()}|${r.year ?? ""}`;
    if (!titleCache.has(key)) {
      titleCache.set(
        key,
        (async () => {
          const ref = r.tmdbId
            ? { tmdbId: r.tmdbId, mediaType: r.mediaType as MediaType, name: r.name, year: r.year }
            : await findByNameYear(r.name, r.year, r.mediaType);
          if (!ref) return null;
          return resolveTitle(db, ref, { refresh: false });
        })(),
      );
    }
    return titleCache.get(key)!;
  };

  try {
    await pool(data.watches, 6, async (r) => {
      let titleId: number | null;
      try {
        titleId = await titleFor(r);
      } catch (e) {
        if (e instanceof TmdbConfigError) throw e;
        titleId = null;
      }
      if (!titleId) {
        unmatched.push(`${r.name}${r.year ? ` (${r.year})` : ""}`);
        return;
      }
      if (r.source === "letterboxd" && r.watchedOn) {
        const [dupe] = await db
          .select({ id: watches.id })
          .from(watches)
          .where(
            and(
              eq(watches.source, "letterboxd"),
              eq(watches.titleId, titleId),
              eq(watches.watchedOn, r.watchedOn),
              sql`${watches.externalId} <> ${r.externalId}`,
            ),
          );
        if (dupe) {
          skipped++;
          return;
        }
      }
      if (r.source === "letterboxd" && !r.watchedOn) {
        // Undated export rows only fill gaps; skip when the film already has any Letterboxd watch.
        const [any] = await db
          .select({ id: watches.id })
          .from(watches)
          .where(and(eq(watches.source, "letterboxd"), eq(watches.titleId, titleId)));
        if (any) {
          skipped++;
          return;
        }
      }
      const res = await db
        .insert(watches)
        .values({
          titleId,
          source: r.source,
          externalId: r.externalId,
          rating: r.rating,
          liked: r.liked,
          watchedOn: r.watchedOn,
          rewatch: r.rewatch,
          review: r.review,
        })
        .onConflictDoUpdate({
          target: [watches.source, watches.externalId],
          set: { rating: r.rating, liked: r.liked, review: r.review },
        })
        .returning({ inserted: sql<boolean>`(xmax = 0)` });
      if (res[0]?.inserted) added++;
      else skipped++;
    });

    await pool(data.watchlist, 6, async (r) => {
      const titleId = await titleFor(r).catch(() => null);
      if (!titleId) {
        unmatched.push(`${r.name}${r.year ? ` (${r.year})` : ""} [watchlist]`);
        return;
      }
      await db
        .insert(watchlist)
        .values({ titleId, source: r.source, addedOn: r.addedOn })
        .onConflictDoNothing();
    });

    await db
      .update(syncRuns)
      .set({ finishedAt: new Date(), added, skipped, unmatched: unmatched.slice(0, 200) })
      .where(eq(syncRuns.id, run.id));
    return { runId: run.id, added, skipped, unmatched };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await db
      .update(syncRuns)
      .set({ finishedAt: new Date(), added, skipped, unmatched: unmatched.slice(0, 200), error })
      .where(eq(syncRuns.id, run.id));
    return { runId: run.id, added, skipped, unmatched, error };
  }
}

/** Fills in genres/directors/providers for titles created without details (e.g. while TMDB was rate limiting). */
export async function backfillDetails(db: DB, limit = 40) {
  const { titles } = await import("@/db/schema");
  const missing = await db
    .select({ tmdbId: titles.tmdbId, mediaType: titles.mediaType })
    .from(titles)
    .where(isNull(titles.detailsFetchedAt))
    .limit(limit);
  await pool(missing, 4, async (t) => {
    await resolveTitle(db, t).catch(() => undefined);
  });
  return missing.length;
}
