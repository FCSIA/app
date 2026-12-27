import { describe, expect, it } from "vitest";
import { clubListInitials, compareClubNames } from "./club-list-display";

describe("clubListInitials", () => {
  it("distinguishes grade clubs, acronyms and names with connectors", () => {
    expect([
      "9th Grade Student Government",
      "10th Grade Student Government",
      "11th Grade Student Government",
      "12th Grade Student Government",
      "AI Research Club",
      "Art & Design Lab",
    ].map(clubListInitials)).toEqual(["9", "10", "11", "12", "AI", "AD"]);
  });

  it("handles single names and punctuation", () => {
    expect(clubListInitials("Robotics Club")).toBe("RO");
    expect(clubListInitials("Échecs")).toBe("ÉC");
    expect(clubListInitials("!")).toBe("C");
  });
});

it("orders grade numbers naturally and then compares names", () => {
  const clubs = ["12th Grade", "Art", "10th Grade", "9th Grade", "11th Grade", "AI"];
  expect(clubs.map((name) => ({ name })).sort(compareClubNames).map(({ name }) => name))
    .toEqual(["9th Grade", "10th Grade", "11th Grade", "12th Grade", "AI", "Art"]);
});
