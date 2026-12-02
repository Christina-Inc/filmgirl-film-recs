import { searchMulti } from "@/lib/tmdb";

// Server-side proxy so the TMDB key never reaches the browser. Used by the friend form and admin.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 100) return Response.json({ results: [] });
  try {
    const results = await searchMulti(q);
    return Response.json({ results }, { headers: { "cache-control": "public, max-age=300" } });
  } catch {
    return Response.json({ results: [], error: "Search is unavailable right now." }, { status: 502 });
  }
}
