import type { Metadata } from "next";
import { Suspense } from "react";
import { getRequestDb } from "@/db";
import { isOwner } from "@/lib/auth";
import { getFriendTrackRecords, getLastGenerated, getPendingFriendRecs, getStats } from "@/lib/queries";
import { getSetting, recentRuns } from "@/lib/sync";
import { Poster } from "@/components/Poster";
import {
  GenerateButton,
  HistoryToggle,
  LetterboxdImport,
  ManualLog,
  ReviewButtons,
  SerializdImport,
  SyncButton,
} from "./panels";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="card p-6">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

async function Admin() {
  if (!(await isOwner())) {
    return (
      <div className="card flex max-w-md flex-col items-start gap-4 p-8">
        <p className="font-display text-lg">Admin is for the site owner.</p>
        <a href="/api/auth/login" className="btn-primary">
          Sign in with GitHub
        </a>
      </div>
    );
  }
  const db = await getRequestDb();
  const [pending, runs, stats, generated, historyPublic, friendTracks] = await Promise.all([
    getPendingFriendRecs(db),
    recentRuns(db),
    getStats(db),
    getLastGenerated(db),
    getSetting(db, "historyPublic", false),
    getFriendTrackRecords(db),
  ]);
  const missing = [
    !process.env.TMDB_API_KEY && "TMDB_API_KEY",
    !process.env.ANTHROPIC_API_KEY && "ANTHROPIC_API_KEY (optional, enables Claude ranking)",
    !process.env.LETTERBOXD_USERNAME && "LETTERBOXD_USERNAME",
    !process.env.CRON_SECRET && "CRON_SECRET",
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      {missing.length > 0 && (
        <div className="rounded-xl border border-gold/50 bg-gold/10 p-4 text-sm">
          Not configured yet: {missing.join(", ")}. See <code>.env.example</code>.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Recommendations" aside={<span className="text-xs text-muted">{generated ? `last run ${generated.toLocaleString("en-US")}` : "never run"}</span>}>
          <p className="mb-4 text-sm text-muted">
            {stats.films} films and {stats.shows} shows logged. Picks regenerate nightly; run it now after a big import.
          </p>
          <GenerateButton />
        </Section>

        <Section title={`Friend recs${pending.length ? ` (${pending.length})` : ""}`}>
          {pending.length === 0 ? (
            <p className="text-sm text-muted">Nothing waiting. Share <code>/recommend</code> with friends.</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {pending.map((r) => (
                <li key={r.id} className="flex gap-3">
                  <Poster path={r.posterPath} name={r.name} size="w92" className="w-12 shrink-0 !rounded-md" />
                  <div className="flex-1 text-sm">
                    <div>
                      <span className="font-medium">{r.name}</span> {r.year && <span className="text-muted">({r.year})</span>}
                      {r.seen && <span className="ml-2 rounded bg-surface-2 px-1.5 text-xs text-muted">already seen</span>}
                    </div>
                    <div className="text-friend">from {r.friendName}</div>
                    {r.note && <p className="mt-1 italic">“{r.note}”</p>}
                  </div>
                  <ReviewButtons id={r.id} />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Friend track records">
          {friendTracks.length === 0 ? (
            <p className="text-sm text-muted">Approve a few friend recs to see whose picks land.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-muted">
                <tr>
                  <th className="py-2 pr-4">Friend</th>
                  <th className="py-2 pr-4">Recs</th>
                  <th className="py-2 pr-4">Watched</th>
                  <th className="py-2">Avg rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {friendTracks.map((f) => (
                  <tr key={f.name}>
                    <td className="py-2 pr-4 text-friend">{f.name}</td>
                    <td className="py-2 pr-4">{f.recommended}</td>
                    <td className="py-2 pr-4">{f.watched}</td>
                    <td className="py-2">{f.avgRating === null ? <span className="text-muted">—</span> : `${f.avgRating}★`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        <Section title="Letterboxd">
          <p className="mb-3 text-sm text-muted">
            New diary entries sync from your RSS feed once a day (use Sync RSS now for anything newer). For your full history, upload the export zip from
            Letterboxd → Settings → Data → Export your data.
          </p>
          <div className="flex flex-col gap-4">
            <SyncButton />
            <LetterboxdImport />
          </div>
        </Section>

        <Section title="Serializd">
          <SerializdImport />
        </Section>

        <Section title="Log a watch">
          <ManualLog />
        </Section>

        <Section title="Privacy">
          <HistoryToggle initial={historyPublic} />
          <form action="/api/auth/logout" method="post" className="mt-6">
            <button className="btn-ghost">Sign out</button>
          </form>
        </Section>
      </div>

      <Section title="Sync history">
        {runs.length === 0 ? (
          <p className="text-sm text-muted">No imports yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-muted">
                <tr>
                  <th className="py-2 pr-4">When</th>
                  <th className="py-2 pr-4">Source</th>
                  <th className="py-2 pr-4">Added</th>
                  <th className="py-2 pr-4">Skipped</th>
                  <th className="py-2">Issues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {runs.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="py-2 pr-4 whitespace-nowrap">{r.startedAt.toLocaleString("en-US")}</td>
                    <td className="py-2 pr-4">{r.source}</td>
                    <td className="py-2 pr-4">{r.added}</td>
                    <td className="py-2 pr-4">{r.skipped}</td>
                    <td className="py-2 text-muted">
                      {r.error && <div className="text-accent">{r.error}</div>}
                      {!r.finishedAt && !r.error && "running…"}
                      {r.unmatched.length > 0 && (
                        <details>
                          <summary className="cursor-pointer">{r.unmatched.length} not matched</summary>
                          <p className="mt-1 text-xs">{r.unmatched.join(" · ")}</p>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

export default function AdminPage() {
  return (
    <>
      <h1 className="mb-6 font-display text-4xl font-semibold tracking-tight">Admin</h1>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-surface-2" />}>
        <Admin />
      </Suspense>
    </>
  );
}
