// Pure scoring: no DB or network, so it's unit-testable.

export type HistoryItem = {
  titleId: number;
  name: string;
  mediaType: "movie" | "tv";
  rating: number | null;
  liked: boolean;
  lastWatched: string | null;
  genres: string[];
  people: { id: number; name: string }[];
};

export type TasteProfile = {
  meanRating: number;
  genreAffinity: Map<string, number>;
  personAffinity: Map<number, { name: string; value: number }>;
};

const SHRINK = 3;

export function buildTasteProfile(history: HistoryItem[]): TasteProfile {
  const rated = history.filter((h) => h.rating !== null);
  const meanRating = rated.length ? rated.reduce((s, h) => s + h.rating!, 0) / rated.length : 3.5;

  const genreSums = new Map<string, { sum: number; n: number }>();
  const personSums = new Map<number, { name: string; sum: number; n: number }>();
  for (const h of history) {
    // Unrated but liked counts as a strong positive; unrated otherwise as neutral.
    const delta = h.rating !== null ? h.rating - meanRating : h.liked ? 1 : 0;
    const d = h.liked && h.rating !== null ? delta + 0.25 : delta;
    for (const g of h.genres) {
      const s = genreSums.get(g) ?? { sum: 0, n: 0 };
      s.sum += d;
      s.n++;
      genreSums.set(g, s);
    }
    for (const p of h.people) {
      const s = personSums.get(p.id) ?? { name: p.name, sum: 0, n: 0 };
      s.sum += d;
      s.n++;
      personSums.set(p.id, s);
    }
  }
  const genreAffinity = new Map([...genreSums].map(([g, s]) => [g, s.sum / (s.n + SHRINK)]));
  const personAffinity = new Map(
    [...personSums].map(([id, s]) => [id, { name: s.name, value: s.sum / (s.n + SHRINK) }]),
  );
  return { meanRating, genreAffinity, personAffinity };
}

/** How strongly a watched title should pull in its TMDB neighbours. 0 = not a seed. */
export function seedWeight(h: HistoryItem, today = new Date()): number {
  const r = h.rating ?? (h.liked ? 4.5 : null);
  if (r === null || (r < 4 && !h.liked)) return 0;
  const base = r - 3 + (h.liked ? 0.5 : 0);
  if (!h.lastWatched) return base * 0.5;
  const ageDays = (today.getTime() - new Date(h.lastWatched).getTime()) / 86_400_000;
  return base * recencyFactor(ageDays);
}

/** Recency tiers for seed weighting: the first tier a watch falls inside wins. */
const RECENCY_TIERS = [
  { maxDays: 3 * 365, factor: 0.7 },
  { maxDays: 365, factor: 1 },
];
const STALE_FACTOR = 0.5;

export function recencyFactor(ageDays: number): number {
  return RECENCY_TIERS.find((t) => ageDays <= t.maxDays)?.factor ?? STALE_FACTOR;
}

export type Candidate = {
  key: string; // `${mediaType}:${tmdbId}`
  tmdbId: number;
  mediaType: "movie" | "tv";
  name: string;
  year: number | null;
  voteAverage: number;
  voteCount: number;
  seeds: { titleId: number; name: string; rating: number | null; weight: number }[];
  friendNames: string[];
  friendRecIds: number[];
  /** Avg rating the owner gave to titles previously recommended by these friends (null if none watched yet). */
  friendTrack: number | null;
  onWatchlist: boolean;
  // Filled in after TMDB details are fetched:
  titleId?: number;
  genres?: string[];
  people?: { id: number; name: string }[];
};

export type ScoreBreakdown = {
  total: number;
  seeds: number;
  genre: number;
  people: number;
  quality: number;
  friend: number;
  watchlist: number;
};

/** Rough score before details are fetched, used to choose which candidates are worth a TMDB details call. */
export function preScore(c: Candidate): number {
  const seed = Math.sqrt(c.seeds.reduce((s, x) => s + x.weight, 0));
  const quality = c.voteCount >= 50 ? (c.voteAverage - 6.5) * 0.3 : -0.2;
  return seed + quality + (c.friendNames.length ? 3 : 0) + (c.onWatchlist ? 1 : 0);
}

export function scoreCandidate(c: Candidate, taste: TasteProfile): ScoreBreakdown {
  const seeds = Math.sqrt(c.seeds.reduce((s, x) => s + x.weight, 0));

  const g = (c.genres ?? []).map((x) => taste.genreAffinity.get(x) ?? 0);
  const genre = g.length ? (g.reduce((a, b) => a + b, 0) / g.length) * 1.5 : 0;

  const p = (c.people ?? []).map((x) => taste.personAffinity.get(x.id)?.value ?? 0);
  const people = p.length ? Math.max(...p) * 2 : 0;

  const quality = c.voteCount >= 50 ? (c.voteAverage - 6.5) * 0.3 : -0.2;

  let friend = 0;
  if (c.friendNames.length) {
    friend = 1.5 + 0.5 * (c.friendNames.length - 1);
    if (c.friendTrack !== null) friend += (c.friendTrack - taste.meanRating) * 0.8;
  }
  const watchlist = c.onWatchlist ? 1 : 0;

  const total = seeds + genre + people + quality + friend + watchlist;
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    total: round(total),
    seeds: round(seeds),
    genre: round(genre),
    people: round(people),
    quality: round(quality),
    friend: round(friend),
    watchlist: round(watchlist),
  };
}

/**
 * Star glyphs for a rating on TMDB's 10-point scale (Letterboxd 0–5 ratings are
 * stored doubled by callers), so TMDB vote averages can share the same display.
 */
export function stars(r: number | null): string {
  if (r === null) return "";
  const outOfFive = r / 2;
  return "★".repeat(Math.floor(outOfFive)) + (outOfFive % 1 ? "½" : "");
}

/** Plain-language reason used when Claude isn't configured (and as context for Claude). */
export function templateReason(c: Candidate, taste: TasteProfile): string {
  const parts: string[] = [];
  if (c.friendNames.length) parts.push(`Recommended by ${listJoin(c.friendNames)}`);
  const topSeeds = [...c.seeds].sort((a, b) => b.weight - a.weight).slice(0, 2);
  if (topSeeds.length) {
    parts.push(
      `because you loved ${listJoin(topSeeds.map((s) => `${s.name}${s.rating ? ` (${stars(s.rating * 2)})` : ""}`))}`,
    );
  }
  const fav = (c.people ?? [])
    .map((p) => taste.personAffinity.get(p.id))
    .filter((x): x is { name: string; value: number } => !!x && x.value > 0.2)
    .sort((a, b) => b.value - a.value)[0];
  if (fav) parts.push(`from ${fav.name}, whose work you rate highly`);
  if (c.onWatchlist && !parts.length) parts.push("Already on your watchlist");
  else if (c.onWatchlist) parts.push("and it's on your watchlist");
  const s = parts.join(", ") || "Highly rated and close to your taste";
  return s.charAt(0).toUpperCase() + s.slice(1) + ".";
}

function listJoin(xs: string[]) {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}
