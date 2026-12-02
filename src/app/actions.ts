"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { dismissals, friendRecs, recommendations, watches } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { parseLetterboxdExport, unzipLetterboxdExport } from "@/lib/ingest/letterboxd-csv";
import { parseSerializdImport } from "@/lib/ingest/serializd";
import { importRecords } from "@/lib/ingest/store";
import { generateRecommendations } from "@/lib/recs/generate";
import { setSetting, syncLetterboxdRss } from "@/lib/sync";
import { resolveTitle } from "@/lib/tmdb";

export type ActionState = { ok: boolean; message: string } | null;

const RATE_LIMIT_PER_HOUR = 6;

const FriendRec = z.object({
  tmdbId: z.coerce.number().int().positive(),
  mediaType: z.enum(["movie", "tv"]),
  friendName: z.string().trim().min(1, "Add your name so I know who to thank.").max(60),
  note: z.string().trim().max(1000).optional(),
  website: z.string().max(0).optional(), // honeypot: real people leave it empty
});

async function ipHash() {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
  return createHash("sha256")
    .update(ip + (process.env.SESSION_SECRET ?? ""))
    .digest("hex")
    .slice(0, 32);
}

export async function submitFriendRec(_prev: ActionState, form: FormData): Promise<ActionState> {
  const parsed = FriendRec.safeParse({
    tmdbId: form.get("tmdbId"),
    mediaType: form.get("mediaType"),
    friendName: form.get("friendName"),
    note: form.get("note") || undefined,
    website: form.get("website") || undefined,
  });
  if (!parsed.success) {
    if (parsed.error.issues.some((i) => i.path[0] === "website")) return { ok: true, message: "Thanks!" };
    const first = parsed.error.issues[0];
    return { ok: false, message: first.path[0] === "tmdbId" ? "Pick a title from the search results." : first.message };
  }

  const db = await getDb();
  const ip = await ipHash();
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(friendRecs)
    .where(and(eq(friendRecs.ipHash, ip), gt(friendRecs.submittedAt, sql`now() - interval '1 hour'`)));
  if (n >= RATE_LIMIT_PER_HOUR) return { ok: false, message: "That's a lot of recommendations! Try again in a bit." };

  try {
    const titleId = await resolveTitle(db, { tmdbId: parsed.data.tmdbId, mediaType: parsed.data.mediaType });
    await db.insert(friendRecs).values({
      titleId,
      friendName: parsed.data.friendName,
      note: parsed.data.note || null,
      ipHash: ip,
    });
  } catch (e) {
    console.error(e);
    return { ok: false, message: "Something went wrong saving that. Please try again." };
  }
  revalidatePath("/admin");
  return { ok: true, message: "Got it, thank you! It's in the queue." };
}

// ---------- owner-only ----------

export async function reviewFriendRec(id: number, status: "approved" | "rejected") {
  await requireOwner();
  const db = await getDb();
  await db.update(friendRecs).set({ status, reviewedAt: new Date() }).where(eq(friendRecs.id, id));
  revalidatePath("/admin");
  revalidatePath("/");
}

export async function importLetterboxdZip(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireOwner();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose your Letterboxd export .zip first." };
  let files: Record<string, string>;
  try {
    if (file.name.endsWith(".csv")) {
      files = { [file.name.replace(/^.*\//, "")]: await file.text() };
    } else {
      files = unzipLetterboxdExport(new Uint8Array(await file.arrayBuffer()));
    }
  } catch {
    return { ok: false, message: "Couldn't read that file. Upload the .zip from Letterboxd → Settings → Data → Export." };
  }
  const data = parseLetterboxdExport(files);
  if (!data.watches.length && !data.watchlist.length) return { ok: false, message: "No films found in that export." };
  const db = await getDb();
  const res = await importRecords(db, "letterboxd-csv", data);
  revalidatePath("/admin");
  revalidatePath("/history");
  return summarize(res);
}

export async function importSerializd(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireOwner();
  const file = form.get("file");
  const text = file instanceof File && file.size ? await file.text() : String(form.get("text") ?? "");
  if (!text.trim()) return { ok: false, message: "Upload a CSV or paste some lines first." };
  const records = parseSerializdImport(text);
  if (!records.length) return { ok: false, message: "Couldn't find any shows in that. Check the format hints below." };
  const db = await getDb();
  const res = await importRecords(db, "serializd-import", { watches: records, watchlist: [] });
  revalidatePath("/admin");
  revalidatePath("/history");
  return summarize(res);
}

function summarize(res: { added: number; skipped: number; unmatched: string[]; error?: string }): ActionState {
  if (res.error) return { ok: false, message: `Stopped early: ${res.error}. Added ${res.added} before that.` };
  const um = res.unmatched.length ? ` ${res.unmatched.length} couldn't be matched on TMDB (listed under Sync history).` : "";
  return { ok: true, message: `Added ${res.added}, skipped ${res.skipped} already imported.${um}` };
}

export async function syncNow(): Promise<ActionState> {
  await requireOwner();
  const res = await syncLetterboxdRss(await getDb());
  revalidatePath("/admin");
  if ("skipped" in res && typeof res.skipped === "string") return { ok: false, message: res.skipped };
  return summarize(res as { added: number; skipped: number; unmatched: string[]; error?: string });
}

export async function regenerate(): Promise<ActionState> {
  await requireOwner();
  try {
    const res = await generateRecommendations(await getDb());
    revalidatePath("/");
    revalidatePath("/admin");
    if (!res.count) return { ok: false, message: "No recommendations yet: import some ratings or approve a friend rec first." };
    return {
      ok: true,
      message: `${res.count} picks from ${res.candidates} candidates${res.usedClaude ? ", ranked by Claude" : " (heuristic ranking; set ANTHROPIC_API_KEY for Claude)"}.`,
    };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Generation failed." };
  }
}

const Manual = z.object({
  tmdbId: z.coerce.number().int().positive(),
  mediaType: z.enum(["movie", "tv"]),
  rating: z.coerce.number().min(0).max(5).optional(),
  watchedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  liked: z.literal("on").optional(),
});

export async function logWatch(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireOwner();
  const p = Manual.safeParse({
    tmdbId: form.get("tmdbId"),
    mediaType: form.get("mediaType"),
    rating: form.get("rating") || undefined,
    watchedOn: form.get("watchedOn") || undefined,
    liked: form.get("liked") || undefined,
  });
  if (!p.success) return { ok: false, message: "Pick a title (and a valid rating/date)." };
  const db = await getDb();
  const titleId = await resolveTitle(db, { tmdbId: p.data.tmdbId, mediaType: p.data.mediaType });
  const watchedOn = p.data.watchedOn ?? new Date().toISOString().slice(0, 10);
  await db
    .insert(watches)
    .values({
      titleId,
      source: "manual",
      externalId: `manual:${titleId}:${watchedOn}`,
      rating: p.data.rating || null,
      liked: !!p.data.liked,
      watchedOn,
    })
    .onConflictDoUpdate({
      target: [watches.source, watches.externalId],
      set: { rating: p.data.rating || null, liked: !!p.data.liked },
    });
  await db.delete(recommendations).where(eq(recommendations.titleId, titleId));
  revalidatePath("/");
  revalidatePath("/history");
  return { ok: true, message: "Logged." };
}

/** Feed card quick action: mark seen (optionally rated) so it leaves the feed. */
export async function markWatched(titleId: number, rating: number | null) {
  await requireOwner();
  const db = await getDb();
  const today = new Date().toISOString().slice(0, 10);
  await db
    .insert(watches)
    .values({ titleId, source: "manual", externalId: `manual:${titleId}:${today}`, rating, watchedOn: today })
    .onConflictDoNothing();
  await db.delete(recommendations).where(eq(recommendations.titleId, titleId));
  revalidatePath("/");
}

export async function dismissTitle(titleId: number) {
  await requireOwner();
  const db = await getDb();
  await db.insert(dismissals).values({ titleId }).onConflictDoNothing();
  await db.delete(recommendations).where(eq(recommendations.titleId, titleId));
  revalidatePath("/");
}

/** Admin "start fresh" button: bring back every dismissed title and drop the current feed. */
export async function clearDismissals(): Promise<ActionState> {
  const db = await getDb();
  await db.delete(dismissals);
  await db.delete(recommendations);
  revalidatePath("/");
  revalidatePath("/admin");
  return { ok: true, message: "Cleared dismissals. Regenerate to rebuild the feed." };
}

export async function setHistoryPublic(value: boolean) {
  await requireOwner();
  await setSetting(await getDb(), "historyPublic", value);
  revalidatePath("/history");
  revalidatePath("/admin");
}
