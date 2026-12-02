import Link from "next/link";
import { Suspense } from "react";
import { getRequestDb } from "@/db";
import { isOwner } from "@/lib/auth";
import { getFeed, getLastGenerated, type FeedSource, type FeedType } from "@/lib/queries";
import { RecCard } from "@/components/RecCard";
import { LENGTHS, matchesLength, parseLength } from "@/lib/runtime";

const SOURCES: { key: FeedSource; label: string }[] = [
  { key: "all", label: "Top picks" },
  { key: "friends", label: "From friends" },
  { key: "watchlist", label: "Watchlist" },
];
const TYPES: { key: FeedType; label: string }[] = [
  { key: "all", label: "Everything" },
  { key: "movie", label: "Films" },
  { key: "tv", label: "TV" },
];

type Params = { source?: string; type?: string; on?: string; len?: string };

function href(current: Params, patch: Params) {
  const next = { ...current, ...patch };
  const sp = new URLSearchParams();
  if (next.source && next.source !== "all") sp.set("source", next.source);
  if (next.type && next.type !== "all") sp.set("type", next.type);
  if (next.on) sp.set("on", next.on);
  if (next.len && next.type === "movie") sp.set("len", next.len);
  const s = sp.toString();
  return s ? `/?${s}` : "/";
}

function Chip({ active, href, children }: { active: boolean; href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`rounded-full border px-3 py-1 text-sm transition-colors ${
        active ? "border-ink bg-ink text-bg" : "border-line text-muted hover:border-ink hover:text-ink"
      }`}
    >
      {children}
    </Link>
  );
}

async function Feed({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const source = (SOURCES.find((s) => s.key === params.source)?.key ?? "all") as FeedSource;
  const type = (TYPES.find((t) => t.key === params.type)?.key ?? "all") as FeedType;
  const db = await getRequestDb();
  const [items, owner, generated] = await Promise.all([getFeed(db, source), isOwner(), getLastGenerated(db)]);

  const typed = items.filter((i) => type === "all" || i.mediaType === type);
  const providerCounts = new Map<string, number>();
  for (const i of typed) for (const p of i.providers) providerCounts.set(p.name, (providerCounts.get(p.name) ?? 0) + 1);
  const providers = [...providerCounts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n]) => n);
  // Length only means something for films; TV runtimes are per episode.
  const len = type === "movie" ? parseLength(params.len) : undefined;
  const shown = typed
    .filter((i) => !params.on || i.providers.some((p) => p.name === params.on))
    .filter((i) => matchesLength(i.runtime, len));
  const current = { source, type, on: params.on, len };

  return (
    <>
      <div className="mb-8 flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {SOURCES.map((s) => (
            <Chip key={s.key} active={source === s.key} href={href(current, { source: s.key, on: undefined })}>
              {s.label}
            </Chip>
          ))}
          <span className="mx-1 hidden w-px bg-line sm:block" />
          {TYPES.map((t) => (
            <Chip key={t.key} active={type === t.key} href={href(current, { type: t.key, on: undefined })}>
              {t.label}
            </Chip>
          ))}
        </div>
        {providers.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Streaming on</span>
            {providers.map((p) => (
              <Chip key={p} active={params.on === p} href={href(current, { on: params.on === p ? undefined : p })}>
                {p}
              </Chip>
            ))}
          </div>
        )}
        {type === "movie" && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Length</span>
            {LENGTHS.map((l) => (
              <Chip key={l.key} active={len === l.key} href={href(current, { len: len === l.key ? undefined : l.key })}>
                {l.label}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {shown.length ? (
        <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 lg:grid-cols-5">
          {shown.map((item) => (
            <RecCard key={item.titleId} item={item} owner={owner} />
          ))}
        </div>
      ) : (
        <EmptyState source={source} owner={owner} />
      )}

      {generated && source === "all" && (
        <p className="mt-12 text-xs text-muted">
          Picks refreshed {generated.toLocaleDateString("en-US", { month: "long", day: "numeric" })}.
        </p>
      )}
    </>
  );
}

function EmptyState({ source, owner }: { source: FeedSource; owner: boolean }) {
  const text =
    source === "friends"
      ? "No friend recommendations waiting. Know something good?"
      : source === "watchlist"
        ? "Nothing from the watchlist yet."
        : owner
          ? "No picks yet. Import your Letterboxd export and generate recommendations from the admin page."
          : "Fresh picks are on the way. In the meantime, recommend something!";
  return (
    <div className="card flex flex-col items-start gap-4 p-8">
      <p className="font-display text-lg">{text}</p>
      <Link href={owner && source === "all" ? "/admin" : "/recommend"} className="btn-primary">
        {owner && source === "all" ? "Go to admin" : "Recommend a title"}
      </Link>
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 lg:grid-cols-5" aria-hidden>
      {Array.from({ length: 10 }, (_, i) => (
        <div key={i} className="flex flex-col gap-3">
          <div className="aspect-[2/3] animate-pulse rounded-xl bg-surface-2" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-surface-2" />
          <div className="h-3 w-1/2 animate-pulse rounded bg-surface-2" />
        </div>
      ))}
    </div>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <>
      <section className="mb-8 max-w-2xl">
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">What to watch next</h1>
        <p className="mt-3 text-muted">
          Picks drawn from my Letterboxd and Serializd diaries, similar titles on TMDB, and the things my friends keep
          telling me to watch.
        </p>
      </section>
      <Suspense fallback={<FeedSkeleton />}>
        <Feed searchParams={searchParams as Promise<Params>} />
      </Suspense>
    </>
  );
}
