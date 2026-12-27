import { describe, expect, it } from "vitest";
import { clubListInitials } from "./club-list-display";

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
