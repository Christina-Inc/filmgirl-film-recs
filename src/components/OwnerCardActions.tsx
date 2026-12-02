"use client";

import { useState, useTransition } from "react";
import { dismissTitle, markWatched } from "@/app/actions";

export function OwnerCardActions({ titleId }: { titleId: number }) {
  const [pending, start] = useTransition();
  const [rating, setRating] = useState<string>("");
  const [open, setOpen] = useState(false);
  if (open) {
    return (
      <div className="mt-1 flex items-center gap-1.5 text-xs">
        <select
          aria-label="Your rating"
          value={rating}
          onChange={(e) => setRating(e.target.value)}
          className="rounded-md border border-line bg-surface px-1.5 py-1"
        >
          <option value="">No rating</option>
          {[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((r) => (
            <option key={r} value={r}>
              {"★".repeat(Math.floor(r))}
              {r % 1 ? "½" : ""}
            </option>
          ))}
        </select>
        <button
          className="rounded-md bg-accent px-2 py-1 font-medium text-accent-ink disabled:opacity-50"
          disabled={pending}
          onClick={() => start(() => markWatched(titleId, rating ? Number(rating) : null))}
        >
          Save
        </button>
        <button className="px-1 text-muted" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    );
  }
  return (
    <div className="mt-1 flex gap-3 text-xs text-muted">
      <button className="hover:text-ink" onClick={() => setOpen(true)} disabled={pending}>
        Watched it
      </button>
      <button className="hover:text-ink" disabled={pending} onClick={() => start(() => dismissTitle(titleId))}>
        Not interested
      </button>
    </div>
  );
}
