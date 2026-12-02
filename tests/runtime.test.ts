import { describe, expect, it } from "vitest";
import { matchesLength, parseLength } from "@/lib/runtime";

describe("runtime buckets", () => {
  it("parses only known keys", () => {
    expect(parseLength("short")).toBe("short");
    expect(parseLength("epic")).toBeUndefined();
    expect(parseLength(undefined)).toBeUndefined();
  });

  it("matches bucket edges", () => {
    expect(matchesLength(99, "short")).toBe(true);
    expect(matchesLength(100, "short")).toBe(false);
    expect(matchesLength(100, "standard")).toBe(true);
    expect(matchesLength(140, "standard")).toBe(true);
    expect(matchesLength(141, "long")).toBe(true);
  });

  it("treats unknown runtimes as unmatched unless no filter is set", () => {
    expect(matchesLength(null, "short")).toBe(false);
    expect(matchesLength(0, "long")).toBe(false);
    expect(matchesLength(null, undefined)).toBe(true);
  });
});
