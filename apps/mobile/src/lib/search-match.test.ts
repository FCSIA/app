import { expect, it } from "vitest";
import { matchesWords } from "./search-match";

it("matches the start of words, not the middle", () => {
  expect(matchesWords("rob", "Robotics Club")).toBe(true);
  expect(matchesWords("rob", "Math Team", "Competition problem solving")).toBe(false);
});

it("needs every word, in any order, across all the text", () => {
  expect(matchesWords("club rob", "Robotics Club")).toBe(true);
  expect(matchesWords("robotics chess", "Robotics Club")).toBe(false);
  expect(matchesWords("co-op", "Co-op night", null)).toBe(true);
});

it("matches everything when nothing is typed", () => {
  expect(matchesWords("  ", "Robotics Club")).toBe(true);
});
