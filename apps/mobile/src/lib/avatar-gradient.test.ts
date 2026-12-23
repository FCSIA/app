import { describe, expect, it } from "vitest";
import { avatarGradient } from "./avatar-gradient";
import { avatarSeed } from "~/apps/shared/avatar-gradient";

describe("avatarGradient", () => {
  it("gives one person the same colors every time, and two people different ones", () => {
    expect(avatarGradient("user-1", true)).toEqual(avatarGradient("user-1", true));
    expect(avatarGradient("user-1", true)).not.toEqual(avatarGradient("user-2", true));
  });

  it("uses a person's id before their name, so a new name keeps the color", () => {
    expect(avatarSeed({ _id: "abc", firstName: "Alex", lastName: "Johnson" })).toBe("abc");
  });

  it("writes colors the phone can draw", () => {
    for (const value of Object.values(avatarGradient("user-1", false))) expect(value).toMatch(/^#[0-9a-f]{6}$/);
  });
});
