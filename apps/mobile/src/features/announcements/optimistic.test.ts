import { describe, expect, it } from "vitest";
import { withFlags } from "./optimistic";

describe("withFlags", () => {
  const items = [{ _id: "a", isRead: false }, { _id: "b", isRead: false }];
  it("changes only the tapped announcement", () => {
    expect(withFlags(items, "b", { isRead: true })).toEqual([{ _id: "a", isRead: false }, { _id: "b", isRead: true }]);
  });
  it("leaves a list without it untouched", () => {
    expect(withFlags(items, "c", { isRead: true })).toBe(items);
  });
});
