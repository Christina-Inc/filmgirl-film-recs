import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getRequestDb } from "@/db";
import { isOwner } from "@/lib/auth";
import { getHistory, getStats } from "@/lib/queries";
import { getSetting } from "@/lib/sync";
import { stars } from "@/lib/recs/score";
import { Poster } from "@/components/Poster";

export const metadata: Metadata = { title: "Diary" };

async function Diary() {
  const db = await getRequestDb();
  const [owner, isPublic] = await Promise.all([isOwner(), getSetting(db, "historyPublic", false)]);
  if (!owner && !isPublic) {
    return (
      <div className="card p-8">
        <p className="font-display text-lg">The diary is private for now.</p>
        <p className="mt-2 text-muted">
          You can still see what&apos;s up next on the <Link href="/" className="underline">watch list</Link>.
        </p>
      </div>
    );
  }
  const [rows, stats] = await Promise.all([getHistory(db), getStats(db)]);
  if (!rows.length) {
    return <p className="text-muted">Nothing logged yet.{owner && " Import a Letterboxd export from the admin page."}</p>;
  }
  return (
    <>
      <p className="mb-6 text-sm text-muted">
        {stats.films} films and {stats.shows} shows across {stats.watches} diary entries
        {!isPublic && owner && " · only you can see this page"}
      </p>
      <ol className="flex flex-col divide-y divide-line">
        {rows.map((w) => (
          <li key={w.id} className="flex gap-4 py-3">
            <Link href={`/title/${w.mediaType}/${w.tmdbId}`} className="w-12 shrink-0">
              <Poster path={w.posterPath} name={w.name} size="w92" className="!rounded-md" />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <Link href={`/title/${w.mediaType}/${w.tmdbId}`} className="font-medium hover:text-accent">
                  {w.name}
                </Link>
                {w.year && <span className="text-sm text-muted">{w.year}</span>}
                <span className="text-gold">{stars(w.rating === null ? null : w.rating * 2)}</span>
                {w.liked && <span className="text-accent">♥</span>}
                {w.rewatch && <span className="text-xs text-muted">rewatch</span>}
              </div>
              <div className="text-xs text-muted">
                {w.watchedOn ?? "undated"} · {w.source === "manual" ? "logged here" : w.source}
              </div>
              {w.review && <p className="mt-1 line-clamp-3 text-sm">{w.review}</p>}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

export default function HistoryPage() {
  return (
    <>
      <h1 className="mb-2 font-display text-4xl font-semibold tracking-tight">Diary</h1>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-surface-2" />}>
        <Diary />
      </Suspense>
    </>
  );
}
