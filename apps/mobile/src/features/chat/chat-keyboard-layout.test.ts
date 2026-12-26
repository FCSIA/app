import { describe, expect, it } from "vitest";
import { chatSafeAreaOffset } from "./chat-keyboard-layout";

describe("chatSafeAreaOffset", () => {
  it("keeps a compact margin above a home indicator and never goes negative", () => {
    expect(chatSafeAreaOffset(34, 8)).toBe(26);
    expect(chatSafeAreaOffset(0, 8)).toBe(0);
    expect(chatSafeAreaOffset(4, 8)).toBe(0);
  });
});
