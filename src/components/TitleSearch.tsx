"use client";

import { useEffect, useId, useRef, useState } from "react";
import { posterUrl } from "@/lib/poster";

export type PickedTitle = {
  tmdbId: number;
  mediaType: "movie" | "tv";
  name: string;
  year: number | null;
  posterPath: string | null;
};

/** TMDB autocomplete via /api/tmdb/search. Renders hidden tmdbId/mediaType inputs for forms. */
export function TitleSearch({
  value,
  onChange,
  placeholder = "Search films and shows…",
}: {
  value: PickedTitle | null;
  onChange: (t: PickedTitle | null) => void;
  placeholder?: string;
}) {
  const [q, setQ] = useState("");
  const [found, setResults] = useState<PickedTitle[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const listId = useId();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const results = q.trim().length < 2 ? [] : found;

  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) return;
    const ctrl = new AbortController();
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal });
        const data = (await res.json()) as { results: PickedTitle[]; error?: string };
        setResults(data.results);
        setError(data.error ?? null);
        setActive(0);
        setOpen(true);
      } catch {
        /* aborted */
      }
    }, 250);
    return () => ctrl.abort();
  }, [q]);

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-line bg-surface p-2">
        {posterUrl(value.posterPath, "w92") && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={posterUrl(value.posterPath, "w92")!} alt="" className="h-14 w-10 rounded object-cover" />
        )}
        <div className="flex-1">
          <div className="font-medium">{value.name}</div>
          <div className="text-xs text-muted">
            {value.mediaType === "tv" ? "TV" : "Film"}
            {value.year ? ` · ${value.year}` : ""}
          </div>
        </div>
        <button type="button" className="px-2 text-sm text-muted hover:text-ink" onClick={() => onChange(null)}>
          Change
        </button>
        <input type="hidden" name="tmdbId" value={value.tmdbId} />
        <input type="hidden" name="mediaType" value={value.mediaType} />
      </div>
    );
  }

  const pick = (t: PickedTitle) => {
    onChange(t);
    setQ("");
    setOpen(false);
  };

  return (
    <div className="relative">
      <input
        className="field"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder={placeholder}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => results.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!open || !results.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            pick(results[active]);
          } else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && (results.length > 0 || error) && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-lg border border-line bg-surface shadow-lg">
          {error && <li className="px-3 py-2 text-sm text-muted">{error}</li>}
          {results.map((r, i) => (
            <li
              key={`${r.mediaType}:${r.tmdbId}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(r);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-3 px-3 py-2 ${i === active ? "bg-surface-2" : ""}`}
            >
              {posterUrl(r.posterPath, "w92") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={posterUrl(r.posterPath, "w92")!} alt="" className="h-12 w-8 rounded object-cover" />
              ) : (
                <div className="h-12 w-8 rounded bg-surface-2" />
              )}
              <div>
                <div className="text-sm font-medium">{r.name}</div>
                <div className="text-xs text-muted">
                  {r.mediaType === "tv" ? "TV" : "Film"}
                  {r.year ? ` · ${r.year}` : ""}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
