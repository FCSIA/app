import { describe, expect, it } from "vitest";
import { clubCapacityLabel, clubListInitials, clubMemberLabel, compareClubNames } from "./club-list-display";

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

it("shows capacity only at 90 percent or above", () => {
  expect(clubCapacityLabel(8, 10)).toBeNull();
  expect(clubCapacityLabel(9, 10)).toBe("Nearly full");
  expect(clubCapacityLabel(10, 10)).toBe("Full");
  expect(clubCapacityLabel(12, 10)).toBe("Full");
  expect(clubCapacityLabel(5)).toBeNull();
  expect(clubCapacityLabel(0, 0)).toBeNull();
  expect([0, 1, 2].map(clubMemberLabel)).toEqual(["0 members", "1 member", "2 members"]);
});
