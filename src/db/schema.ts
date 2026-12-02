import {
  pgTable,
  serial,
  integer,
  text,
  real,
  boolean,
  timestamp,
  jsonb,
  date,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export type MediaType = "movie" | "tv";
export type WatchSource = "letterboxd" | "serializd" | "manual";
export type FriendRecStatus = "pending" | "approved" | "rejected";

export type Person = { id: number; name: string };
export type Provider = { id: number; name: string; logo: string | null };

export const titles = pgTable(
  "titles",
  {
    id: serial("id").primaryKey(),
    tmdbId: integer("tmdb_id").notNull(),
    mediaType: text("media_type").$type<MediaType>().notNull(),
    name: text("name").notNull(),
    year: integer("year"),
    overview: text("overview"),
    posterPath: text("poster_path"),
    genres: jsonb("genres").$type<string[]>().notNull().default([]),
    // Directors for films, creators for TV.
    people: jsonb("people").$type<Person[]>().notNull().default([]),
    runtime: integer("runtime"),
    seasons: integer("seasons"),
    voteAverage: real("vote_average"),
    voteCount: integer("vote_count"),
    // US flatrate providers by default; see TMDB_REGION.
    providers: jsonb("providers").$type<Provider[]>().notNull().default([]),
    detailsFetchedAt: timestamp("details_fetched_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("titles_tmdb_uq").on(t.tmdbId, t.mediaType)],
);

export const watches = pgTable(
  "watches",
  {
    id: serial("id").primaryKey(),
    titleId: integer("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    source: text("source").$type<WatchSource>().notNull(),
    // 0.5–5 stars, null when unrated.
    rating: real("rating"),
    liked: boolean("liked").notNull().default(false),
    watchedOn: date("watched_on"),
    rewatch: boolean("rewatch").notNull().default(false),
    review: text("review"),
    // Stable id from the source (RSS guid, CSV URI, Serializd review id) for dedupe.
    externalId: text("external_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("watches_source_ext_uq").on(t.source, t.externalId),
    index("watches_title_idx").on(t.titleId),
  ],
);

export const watchlist = pgTable(
  "watchlist",
  {
    id: serial("id").primaryKey(),
    titleId: integer("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    source: text("source").$type<WatchSource>().notNull(),
    addedOn: date("added_on"),
  },
  (t) => [uniqueIndex("watchlist_title_source_uq").on(t.titleId, t.source)],
);

export const friendRecs = pgTable(
  "friend_recs",
  {
    id: serial("id").primaryKey(),
    titleId: integer("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    friendName: text("friend_name").notNull(),
    note: text("note"),
    status: text("status").$type<FriendRecStatus>().notNull().default("pending"),
    ipHash: text("ip_hash"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [index("friend_recs_status_idx").on(t.status), index("friend_recs_ip_idx").on(t.ipHash)],
);

export type RecSignals = {
  seeds: { titleId: number; name: string; rating: number | null }[];
  friendRecIds: number[];
  friendNames: string[];
  onWatchlist: boolean;
  heuristic: number;
};

export const recommendations = pgTable(
  "recommendations",
  {
    id: serial("id").primaryKey(),
    titleId: integer("title_id")
      .notNull()
      .references(() => titles.id, { onDelete: "cascade" }),
    rank: integer("rank").notNull(),
    score: real("score").notNull(),
    reason: text("reason").notNull(),
    signals: jsonb("signals").$type<RecSignals>().notNull(),
    batchId: text("batch_id").notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("recs_batch_idx").on(t.batchId), index("recs_title_idx").on(t.titleId)],
);

// Titles the owner marked "not interested" — excluded from every future batch.
export const dismissals = pgTable("dismissals", {
  titleId: integer("title_id")
    .primaryKey()
    .references(() => titles.id, { onDelete: "cascade" }),
  dismissedAt: timestamp("dismissed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const syncRuns = pgTable("sync_runs", {
  id: serial("id").primaryKey(),
  source: text("source").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  added: integer("added").notNull().default(0),
  skipped: integer("skipped").notNull().default(0),
  unmatched: jsonb("unmatched").$type<string[]>().notNull().default([]),
  error: text("error"),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});
