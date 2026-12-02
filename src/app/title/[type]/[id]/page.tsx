import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getRequestDb } from "@/db";
import { getTitleByTmdb } from "@/lib/queries";
import { resolveTitle } from "@/lib/tmdb";
import { stars } from "@/lib/recs/score";
import { Poster } from "@/components/Poster";
import { isOwner } from "@/lib/auth";
import { getSetting } from "@/lib/sync";

async function TitleDetail({ params }: { params: Promise<{ type: string; id: string }> }) {
  const { type, id } = await params;
  const tmdbId = parseInt(id, 10);
  if ((type !== "movie" && type !== "tv") || !Number.isFinite(tmdbId)) notFound();
  const db = await getRequestDb();
  let data = await getTitleByTmdb(db, tmdbId, type);
  if (!data) {
    // Not in the local DB yet (e.g. a shared link): fetch it from TMDB once.
    try {
      await resolveTitle(db, { tmdbId, mediaType: type });
    } catch {
      notFound();
    }
    data = await getTitleByTmdb(db, tmdbId, type);
    if (!data) notFound();
  }
  const { title: t, rec, friends, watches } = data;
  const [owner, historyPublic] = await Promise.all([isOwner(), getSetting(db, "historyPublic", false)]);
  const showMine = owner || historyPublic;

  return (
    <div className="grid gap-8 sm:grid-cols-[240px_1fr]">
      <Poster path={t.posterPath} name={t.name} size="w500" className="w-48 sm:w-full" />
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-sm uppercase tracking-wide text-muted">{t.mediaType === "tv" ? "TV series" : "Film"}</p>
          <h1 className="font-display text-4xl font-semibold tracking-tight">
            {t.name} {t.year && <span className="font-normal text-muted">({t.year})</span>}
          </h1>
          <p className="mt-2 text-sm text-muted">
            {[
              t.people.length ? `${t.mediaType === "movie" ? "Directed by" : "Created by"} ${t.people.map((p) => p.name).join(", ")}` : null,
              t.mediaType === "movie" && t.runtime ? `${t.runtime} min` : null,
              t.mediaType === "tv" && t.seasons ? `${t.seasons} season${t.seasons > 1 ? "s" : ""}` : null,
              t.genres.join(", ") || null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>

        {rec && (
          <div className="card border-l-4 border-l-accent p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-accent">Why it&apos;s on the list</p>
            <p className="mt-1">{rec.reason}</p>
          </div>
        )}

        {friends.length > 0 && (
          <div className="flex flex-col gap-2">
            {friends.map((f, i) => (
              <blockquote key={i} className="card border-l-4 border-l-friend p-4">
                {f.note ? <p className="italic">“{f.note}”</p> : <p className="italic">Recommended</p>}
                <footer className="mt-1 text-sm text-friend">— {f.name}</footer>
              </blockquote>
            ))}
          </div>
        )}

        {t.overview && <p className="max-w-2xl leading-relaxed">{t.overview}</p>}

        {t.providers.length > 0 && (
          <p className="text-sm">
            <span className="text-muted">Streaming on </span>
            {t.providers.map((p) => p.name).join(", ")}
          </p>
        )}

        {showMine && watches.length > 0 && (
          <div>
            <h2 className="font-display text-lg font-semibold">In the diary</h2>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {watches.map((w) => (
                <li key={w.id}>
                  <span className="text-gold">{stars(w.rating)}</span> {w.liked && "♥ "}
                  <span className="text-muted">
                    {w.watchedOn ?? "undated"} · {w.source}
                  </span>
                  {w.review && <p className="mt-1 text-muted">{w.review}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex gap-3">
          <a className="btn-ghost" href={`https://www.themoviedb.org/${t.mediaType}/${t.tmdbId}`} target="_blank" rel="noreferrer">
            TMDB
          </a>
          {t.mediaType === "movie" && (
            <a className="btn-ghost" href={`https://letterboxd.com/tmdb/${t.tmdbId}`} target="_blank" rel="noreferrer">
              Letterboxd
            </a>
          )}
          <Link className="btn-ghost" href="/recommend">
            Recommend something else
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function TitlePage({ params }: PageProps<"/title/[type]/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-surface-2" />}>
      <TitleDetail params={params} />
    </Suspense>
  );
}
