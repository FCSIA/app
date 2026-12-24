import { describe, expect, it } from "vitest";
import { isPrivateToAccount, STORAGE_KEYS } from "./storage-keys";

describe("isPrivateToAccount", () => {
  it("covers unsent messages and searches but keeps the phone's look", () => {
    expect(isPrivateToAccount(`${STORAGE_KEYS.chatDraftPrefix}:user:club:channel`)).toBe(true);
    expect(isPrivateToAccount(STORAGE_KEYS.recentSearches)).toBe(true);
    expect(isPrivateToAccount(STORAGE_KEYS.theme)).toBe(false);
    expect(isPrivateToAccount(STORAGE_KEYS.customTheme)).toBe(false);
  });
});
