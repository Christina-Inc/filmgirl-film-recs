import "server-only";
import { and, asc, desc, eq, inArray, notExists, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { summarizeFriends } from "./friends";
import { dismissals, friendRecs, recommendations, titles, watches, watchlist, type Provider } from "@/db/schema";

export type FeedSource = "all" | "friends" | "watchlist";
export type FeedType = "all" | "movie" | "tv";

export type FeedItem = {
  titleId: number;
  tmdbId: number;
  mediaType: "movie" | "tv";
  name: string;
  year: number | null;
  posterPath: string | null;
  genres: string[];
  runtime: number | null;
  seasons: number | null;
  providers: Provider[];
  reason: string | null;
  friends: { name: string; note: string | null }[];
  onWatchlist: boolean;
};

const titleCols = {
  titleId: titles.id,
  tmdbId: titles.tmdbId,
  mediaType: titles.mediaType,
  name: titles.name,
  year: titles.year,
  posterPath: titles.posterPath,
  genres: titles.genres,
  runtime: titles.runtime,
  seasons: titles.seasons,
  providers: titles.providers,
};

const unseen = (db: DB) =>
  and(
    notExists(db.select({ x: sql`1` }).from(watches).where(eq(watches.titleId, titles.id))),
    notExists(db.select({ x: sql`1` }).from(dismissals).where(eq(dismissals.titleId, titles.id))),
  );

export async function getFeed(db: DB, source: FeedSource): Promise<FeedItem[]> {
  let base: (Omit<FeedItem, "friends" | "onWatchlist" | "reason"> & { reason: string | null })[];
  if (source === "friends") {
    base = await db
      .selectDistinctOn([titles.id], { ...titleCols, reason: sql<string | null>`null` })
      .from(friendRecs)
      .innerJoin(titles, eq(titles.id, friendRecs.titleId))
      .where(and(eq(friendRecs.status, "approved"), unseen(db)))
      .orderBy(titles.id, desc(friendRecs.submittedAt));
  } else if (source === "watchlist") {
    base = await db
      .selectDistinctOn([titles.id], { ...titleCols, reason: sql<string | null>`null` })
      .from(watchlist)
      .innerJoin(titles, eq(titles.id, watchlist.titleId))
      .where(unseen(db))
      .orderBy(titles.id);
  } else {
    base = await db
      .select({ ...titleCols, reason: recommendations.reason })
      .from(recommendations)
      .innerJoin(titles, eq(titles.id, recommendations.titleId))
      .where(unseen(db))
      .orderBy(asc(recommendations.rank));
  }
  const ids = base.map((b) => b.titleId).concat(-1);

  const [friendRows, wlRows, reasonRows] = await Promise.all([
    db
      .select({ titleId: friendRecs.titleId, name: friendRecs.friendName, note: friendRecs.note })
      .from(friendRecs)
      .where(and(eq(friendRecs.status, "approved"), inArray(friendRecs.titleId, ids)))
      .orderBy(asc(friendRecs.submittedAt)),
    db.select({ titleId: watchlist.titleId }).from(watchlist).where(inArray(watchlist.titleId, ids)),
    source === "all"
      ? Promise.resolve([])
      : db
          .select({ titleId: recommendations.titleId, reason: recommendations.reason })
          .from(recommendations)
          .where(inArray(recommendations.titleId, ids)),
  ]);
  const friends = new Map<number, { name: string; note: string | null }[]>();
  for (const f of friendRows) friends.set(f.titleId, [...(friends.get(f.titleId) ?? []), { name: f.name, note: f.note }]);
  const wl = new Set(wlRows.map((r) => r.titleId));
  const reasons = new Map(reasonRows.map((r) => [r.titleId, r.reason]));

  return base.map((b) => ({
    ...b,
    reason: b.reason ?? reasons.get(b.titleId) ?? null,
    friends: friends.get(b.titleId) ?? [],
    onWatchlist: wl.has(b.titleId),
  }));
}

export async function getLastGenerated(db: DB) {
  const [row] = await db
    .select({ at: recommendations.generatedAt })
    .from(recommendations)
    .orderBy(desc(recommendations.generatedAt))
    .limit(1);
  return row?.at ?? null;
}

export async function getHistory(db: DB, limit = 200) {
  return db
    .select({
      id: watches.id,
      source: watches.source,
      rating: watches.rating,
      liked: watches.liked,
      watchedOn: watches.watchedOn,
      rewatch: watches.rewatch,
      review: watches.review,
      titleId: titles.id,
      tmdbId: titles.tmdbId,
      mediaType: titles.mediaType,
      name: titles.name,
      year: titles.year,
      posterPath: titles.posterPath,
    })
    .from(watches)
    .innerJoin(titles, eq(titles.id, watches.titleId))
    .orderBy(sql`${watches.watchedOn} desc nulls last`, desc(watches.id))
    .limit(limit);
}

export async function getStats(db: DB) {
  const [row] = await db
    .select({
      watches: sql<number>`count(*)::int`,
      films: sql<number>`count(distinct ${watches.titleId}) filter (where ${titles.mediaType} = 'movie')::int`,
      shows: sql<number>`count(distinct ${watches.titleId}) filter (where ${titles.mediaType} = 'tv')::int`,
    })
    .from(watches)
    .innerJoin(titles, eq(titles.id, watches.titleId));
  return row;
}

export async function getPendingFriendRecs(db: DB) {
  return db
    .select({
      id: friendRecs.id,
      friendName: friendRecs.friendName,
      note: friendRecs.note,
      submittedAt: friendRecs.submittedAt,
      tmdbId: titles.tmdbId,
      mediaType: titles.mediaType,
      name: titles.name,
      year: titles.year,
      posterPath: titles.posterPath,
      seen: sql<boolean>`exists (select 1 from ${watches} where ${watches.titleId} = ${titles.id})`,
    })
    .from(friendRecs)
    .innerJoin(titles, eq(titles.id, friendRecs.titleId))
    .where(eq(friendRecs.status, "pending"))
    .orderBy(asc(friendRecs.submittedAt));
}

export async function getTitleByTmdb(db: DB, tmdbId: number, mediaType: "movie" | "tv") {
  const [t] = await db
    .select()
    .from(titles)
    .where(and(eq(titles.tmdbId, tmdbId), eq(titles.mediaType, mediaType)));
  if (!t) return null;
  const [rec] = await db.select().from(recommendations).where(eq(recommendations.titleId, t.id)).limit(1);
  const friends = await db
    .select({ name: friendRecs.friendName, note: friendRecs.note, at: friendRecs.submittedAt })
    .from(friendRecs)
    .where(and(eq(friendRecs.titleId, t.id), eq(friendRecs.status, "approved")));
  const myWatches = await db.select().from(watches).where(eq(watches.titleId, t.id)).orderBy(desc(watches.watchedOn));
  return { title: t, rec: rec ?? null, friends, watches: myWatches };
}

/** How each friend's approved recs have landed: count, how many were watched, and the average rating given. */
export async function getFriendTrackRecords(db: DB) {
  const rows = await db
    .select({
      friendName: friendRecs.friendName,
      titleId: friendRecs.titleId,
      rating: sql<number | null>`(select avg(${watches.rating})::real from ${watches} where ${watches.titleId} = ${friendRecs.titleId})`,
      watched: sql<boolean>`exists (select 1 from ${watches} where ${watches.titleId} = ${friendRecs.titleId})`,
    })
    .from(friendRecs)
    .where(eq(friendRecs.status, "approved"));
  return summarizeFriends(rows);
}
