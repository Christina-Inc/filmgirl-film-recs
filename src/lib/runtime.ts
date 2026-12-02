export type LengthKey = "short" | "standard" | "long";

export const LENGTHS: { key: LengthKey; label: string; min: number; max: number }[] = [
  { key: "short", label: "Under 100 min", min: 0, max: 99 },
  { key: "standard", label: "100–140 min", min: 100, max: 140 },
  { key: "long", label: "Over 140 min", min: 141, max: Infinity },
];

export function parseLength(value: string | undefined): LengthKey | undefined {
  return LENGTHS.find((l) => l.key === value)?.key;
}

/** True when a film's runtime falls in the bucket. Unknown runtimes only match when no bucket is selected. */
export function matchesLength(runtime: number | null, length: LengthKey | undefined): boolean {
  if (!length) return true;
  if (runtime === null || runtime <= 0) return false;
  const bucket = LENGTHS.find((l) => l.key === length)!;
  return runtime >= bucket.min && runtime <= bucket.max;
}
