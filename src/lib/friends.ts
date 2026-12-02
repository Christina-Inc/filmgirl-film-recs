export type FriendRecRow = { friendName: string; titleId: number; rating: number | null; watched: boolean };

export type FriendTrack = {
  name: string;
  recommended: number;
  watched: number;
  /** Mean of the owner's ratings on watched recs that have a rating; null if none. */
  avgRating: number | null;
};

/**
 * Rolls approved friend recs up per friend. Names are grouped case-insensitively and
 * a title recommended twice by the same friend counts once.
 */
export function summarizeFriends(rows: FriendRecRow[]): FriendTrack[] {
  const byFriend = new Map<string, { name: string; titles: Map<number, FriendRecRow> }>();
  for (const r of rows) {
    const key = r.friendName.trim().toLowerCase();
    if (!key) continue;
    const entry = byFriend.get(key) ?? { name: r.friendName.trim(), titles: new Map() };
    entry.titles.set(r.titleId, r);
    byFriend.set(key, entry);
  }
  return [...byFriend.values()]
    .map(({ name, titles }) => {
      const recs = [...titles.values()];
      const ratings = recs.filter((r) => r.watched && r.rating !== null).map((r) => r.rating!);
      return {
        name,
        recommended: recs.length,
        watched: recs.filter((r) => r.watched).length,
        avgRating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
      };
    })
    .sort((a, b) => (b.avgRating ?? -1) - (a.avgRating ?? -1) || b.recommended - a.recommended || a.name.localeCompare(b.name));
}
