import "server-only";
import { desc, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { settings, syncRuns } from "@/db/schema";
import { fetchLetterboxdRss } from "@/lib/ingest/letterboxd-rss";
import { backfillDetails, importRecords, type ImportResult } from "@/lib/ingest/store";

export async function syncLetterboxdRss(db: DB): Promise<ImportResult | { skipped: string }> {
  const user = process.env.LETTERBOXD_USERNAME;
  if (!user) return { skipped: "LETTERBOXD_USERNAME is not set" };
  try {
    const records = await fetchLetterboxdRss(user);
    return await importRecords(db, "letterboxd-rss", { watches: records, watchlist: [] });
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    const [run] = await db
      .insert(syncRuns)
      .values({ source: "letterboxd-rss", finishedAt: new Date(), error })
      .returning({ id: syncRuns.id });
    return { runId: run.id, added: 0, skipped: 0, unmatched: [], error };
  }
}

export async function runScheduledSync(db: DB) {
  const letterboxd = await syncLetterboxdRss(db);
  const backfilled = await backfillDetails(db);
  return { letterboxd, backfilled };
}

export async function recentRuns(db: DB, limit = 12) {
  return db.select().from(syncRuns).orderBy(desc(syncRuns.startedAt)).limit(limit);
}

export async function getSetting<T>(db: DB, key: string, fallback: T): Promise<T> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key));
  return row ? (row.value as T) : fallback;
}

export async function setSetting(db: DB, key: string, value: unknown) {
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}
