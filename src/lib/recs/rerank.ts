import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { HistoryItem } from "./score";
import { stars } from "./score";

export type RerankInput = {
  id: number; // local titles.id
  name: string;
  year: number | null;
  mediaType: "movie" | "tv";
  genres: string[];
  people: string[];
  overview: string | null;
  heuristic: number;
  templateReason: string;
  seeds: string[];
  friends: { name: string; note: string | null }[];
  onWatchlist: boolean;
};

export type RerankPick = { id: number; reason: string };

const PicksSchema = z.object({
  picks: z
    .array(
      z.object({
        id: z.number().int().describe("The candidate id, copied exactly from the list"),
        reason: z.string().describe("One sentence, under 30 words, addressed to the reader as \"you\""),
      }),
    )
    .describe("Best picks first"),
});

const SYSTEM = `You pick films and TV shows for one person (the site owner) from a list of candidates that a recommender has already gathered for them. You see their taste profile (ratings from Letterboxd and Serializd) and the candidates with the signals behind them.

Choose the candidates they are most likely to love, best first, and write one sentence for each saying why. The sentence is shown under the poster on their recommendations page, so write it to them ("you"), name the specific titles, people or friends that connect it to their taste, and avoid generic praise or plot summary. When a friend recommended something, mention the friend by name; treat friend picks as strong but not automatic: skip one only if it clearly clashes with their taste.

Keep a mix of films and TV when both are present, and avoid near-duplicates (several entries from the same franchise or season run). Use only ids from the candidate list.`;

function profileText(history: HistoryItem[], genreAffinity: [string, number][]) {
  const rated = history.filter((h) => h.rating !== null);
  const top = [...rated].sort((a, b) => b.rating! - a.rating! || (b.lastWatched ?? "").localeCompare(a.lastWatched ?? "")).slice(0, 40);
  const recent = [...history].sort((a, b) => (b.lastWatched ?? "").localeCompare(a.lastWatched ?? "")).slice(0, 25);
  const low = [...rated].filter((h) => h.rating! <= 2).slice(0, 15);
  const fmt = (h: HistoryItem) => `${h.name} [${h.mediaType}]${h.rating ? ` ${stars(h.rating)}` : ""}${h.liked ? " ♥" : ""}`;
  return [
    `Favourites: ${top.map(fmt).join("; ")}`,
    `Recently watched: ${recent.map(fmt).join("; ")}`,
    low.length ? `Disliked: ${low.map(fmt).join("; ")}` : "",
    `Genre leanings (positive = rates above their average): ${genreAffinity
      .map(([g, v]) => `${g} ${v > 0 ? "+" : ""}${v.toFixed(2)}`)
      .join(", ")}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function candidateText(c: RerankInput) {
  const bits = [
    `id=${c.id}`,
    `${c.name}${c.year ? ` (${c.year})` : ""} [${c.mediaType}]`,
    c.genres.length ? `genres: ${c.genres.join(", ")}` : "",
    c.people.length ? `${c.mediaType === "movie" ? "dir" : "created by"}: ${c.people.join(", ")}` : "",
    c.seeds.length ? `similar to: ${c.seeds.join(", ")}` : "",
    c.friends.length
      ? `friend recs: ${c.friends.map((f) => `${f.name}${f.note ? ` ("${f.note.slice(0, 200)}")` : ""}`).join("; ")}`
      : "",
    c.onWatchlist ? "on their watchlist" : "",
    `score ${c.heuristic.toFixed(2)}`,
    c.overview ? `about: ${c.overview.slice(0, 220)}` : "",
  ];
  return bits.filter(Boolean).join(" | ");
}

/**
 * Asks Claude to choose and explain the final picks. Returns null when no API key is
 * configured or the call fails, so callers can fall back to heuristic order.
 */
export async function rerankWithClaude(
  candidates: RerankInput[],
  history: HistoryItem[],
  genreAffinity: [string, number][],
  count: number,
  client?: Pick<Anthropic, "beta">,
): Promise<RerankPick[] | null> {
  if (!client && !process.env.ANTHROPIC_API_KEY) return null;
  const anthropic = client ?? new Anthropic();
  const ids = new Set(candidates.map((c) => c.id));

  try {
    const response = await anthropic.beta.messages.parse({
      model: process.env.RECS_MODEL || "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(PicksSchema) },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `Their taste profile:\n${profileText(history, genreAffinity)}\n\nCandidates (${candidates.length}):\n${candidates
            .map(candidateText)
            .join("\n")}\n\nPick the best ${count}.`,
        },
      ],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) return null;
    return validatePicks(response.parsed_output.picks, ids, count);
  } catch (e) {
    console.error("Claude re-rank failed; using heuristic order", e);
    return null;
  }
}

/** Drops unknown or duplicate ids and caps the list. */
export function validatePicks(picks: RerankPick[], ids: Set<number>, count: number): RerankPick[] {
  const seen = new Set<number>();
  const out: RerankPick[] = [];
  for (const p of picks) {
    if (!ids.has(p.id) || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push({ id: p.id, reason: p.reason.trim() });
    if (out.length >= count) break;
  }
  return out;
}
