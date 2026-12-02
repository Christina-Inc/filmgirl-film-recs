import Image from "next/image";
import { posterUrl } from "@/lib/poster";

export function Poster({
  path,
  name,
  size = "w342",
  className = "",
}: {
  path: string | null;
  name: string;
  size?: "w92" | "w185" | "w342" | "w500";
  className?: string;
}) {
  const url = posterUrl(path, size);
  return (
    <div className={`relative aspect-[2/3] overflow-hidden rounded-xl bg-surface-2 ${className}`}>
      {url ? (
        <Image src={url} alt={`Poster for ${name}`} fill sizes="(max-width: 640px) 45vw, 220px" className="object-cover" />
      ) : (
        <div className="flex h-full items-center justify-center p-3 text-center font-display text-sm text-muted">{name}</div>
      )}
    </div>
  );
}
