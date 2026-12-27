import { describe, expect, it } from "vitest";
import { clubInitials } from "./club-initials";

describe("clubInitials", () => {
  it("distinguishes grade clubs, acronyms and names with connectors", () => {
    expect([
      "9th Grade Student Government",
      "10th Grade Student Government",
      "11th Grade Student Government",
      "12th Grade Student Government",
      "AI Research Club",
      "Art & Design Lab",
    ].map(clubInitials)).toEqual(["9", "10", "11", "12", "AI", "AD"]);
  });

  it("handles single names and punctuation", () => {
    expect(clubInitials("Robotics Club")).toBe("RO");
    expect(clubInitials("Échecs")).toBe("ÉC");
    expect(clubInitials("!")).toBe("C");
  });
});
