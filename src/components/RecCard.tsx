import Link from "next/link";
import type { FeedItem } from "@/lib/queries";
import { Poster } from "./Poster";
import { OwnerCardActions } from "./OwnerCardActions";

export function RecCard({ item, owner }: { item: FeedItem; owner: boolean }) {
  const href = `/title/${item.mediaType}/${item.tmdbId}`;
  const meta = [
    item.year,
    item.mediaType === "tv" ? (item.seasons ? `${item.seasons} season${item.seasons > 1 ? "s" : ""}` : "TV") : item.runtime ? `${item.runtime} min` : null,
    item.genres.slice(0, 2).join(" / ") || null,
  ].filter(Boolean);
  return (
    <article className="group flex flex-col gap-3">
      <Link href={href} className="relative block">
        <Poster path={item.posterPath} name={item.name} className="transition-transform group-hover:-translate-y-0.5" />
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {item.friends.length > 0 && (
            <span className="rounded-full bg-friend px-2 py-0.5 text-[11px] font-semibold text-white shadow">
              from {item.friends[0].name}
              {item.friends.length > 1 ? ` +${item.friends.length - 1}` : ""}
            </span>
          )}
          {item.onWatchlist && (
            <span className="rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white">watchlist</span>
          )}
        </div>
      </Link>
      <div className="flex flex-1 flex-col gap-1.5">
        <Link href={href} className="font-display text-base font-semibold leading-snug hover:text-accent">
          {item.name}
        </Link>
        <p className="text-xs text-muted">{meta.join(" · ")}</p>
        {item.reason && <p className="text-sm leading-snug">{item.reason}</p>}
        {item.friends.find((f) => f.note) && (
          <p className="line-clamp-3 text-sm italic leading-snug text-friend">
            “{item.friends.find((f) => f.note)!.note}” — {item.friends.find((f) => f.note)!.name}
          </p>
        )}
        {item.providers.length > 0 && (
          <p className="text-xs text-muted">On {item.providers.slice(0, 3).map((p) => p.name).join(", ")}</p>
        )}
        {owner && <OwnerCardActions titleId={item.titleId} />}
      </div>
    </article>
  );
}
