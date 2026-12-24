import { describe, expect, it } from "vitest";
import { MAX_RECENT_SEARCHES, parseRecentSearches, withRecentSearch } from "./recent-searches";

describe("recent searches", () => {
  it("puts the newest first and never repeats one", () => {
    expect(withRecentSearch(["robotics", "chess"], " Chess ")).toEqual(["Chess", "robotics"]);
  });
  it("keeps only the newest few and skips single letters", () => {
    const full = ["aa", "bb", "cc", "dd", "ee"];
    expect(withRecentSearch(full, "ff")).toHaveLength(MAX_RECENT_SEARCHES);
    expect(withRecentSearch(full, "f")).toEqual(full);
  });
  it("treats damaged storage as empty", () => {
    expect(parseRecentSearches("{oops")).toEqual([]);
    expect(parseRecentSearches('["ok", 4, null]')).toEqual(["ok"]);
    expect(parseRecentSearches(null)).toEqual([]);
  });
});
