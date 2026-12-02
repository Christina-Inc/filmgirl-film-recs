export const POSTER_BASE = "https://image.tmdb.org/t/p";

export function posterUrl(path: string | null | undefined, size: "w92" | "w185" | "w342" | "w500" = "w342") {
  return path ? `${POSTER_BASE}/${size}${path}` : null;
}
