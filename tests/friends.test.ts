import { describe, expect, it } from "vitest";
import { summarizeFriends } from "@/lib/friends";

describe("summarizeFriends", () => {
  it("groups names case-insensitively and averages ratings of watched recs", () => {
    const out = summarizeFriends([
      { friendName: "Sam", titleId: 1, rating: 5, watched: true },
      { friendName: "sam ", titleId: 2, rating: 3.5, watched: true },
      { friendName: "Sam", titleId: 3, rating: null, watched: false },
      { friendName: "Jo", titleId: 4, rating: null, watched: true },
    ]);
    expect(out).toEqual([
      { name: "Sam", recommended: 3, watched: 2, avgRating: 4.3 },
      { name: "Jo", recommended: 1, watched: 1, avgRating: null },
    ]);
  });

  it("counts a title once per friend", () => {
    const [sam] = summarizeFriends([
      { friendName: "Sam", titleId: 1, rating: 4, watched: true },
      { friendName: "Sam", titleId: 1, rating: 4, watched: true },
    ]);
    expect(sam.recommended).toBe(1);
  });

  it("ranks by average rating, then volume", () => {
    const names = summarizeFriends([
      { friendName: "A", titleId: 1, rating: 3, watched: true },
      { friendName: "B", titleId: 2, rating: 4.5, watched: true },
      { friendName: "C", titleId: 3, rating: null, watched: false },
      { friendName: "C", titleId: 4, rating: null, watched: false },
      { friendName: "D", titleId: 5, rating: null, watched: false },
    ]).map((f) => f.name);
    expect(names).toEqual(["B", "A", "C", "D"]);
  });
});
