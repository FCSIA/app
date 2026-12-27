import { describe, expect, it } from "vitest";
import { validateFeedbackMetadata } from "./feedbackMetadata";

const metadata = {
  userAgent: "Synthetic Browser", platform: "Synthetic OS", language: "en-US",
  timezone: "America/New_York", viewportWidth: 390, viewportHeight: 844,
  screenWidth: 390, screenHeight: 844, pixelRatio: 3, touchPoints: 5,
  displayMode: "browser" as const,
};

describe("feedback diagnostics", () => {
  it("accepts optional route templates and display preferences", () => {
    expect(validateFeedbackMetadata({
      ...metadata,
      previousRoute: "/docs/[...slug]",
    }).previousRoute).toBe("/docs/[...slug]");
    expect(validateFeedbackMetadata({
      ...metadata,
      previousRoute: "/clubs/[clubId]/channels/[channelId]",
      theme: "high-contrast",
      colorScheme: "dark",
      reducedMotion: true,
      online: false,
    })).toMatchObject({
      previousRoute: "/clubs/[clubId]/channels/[channelId]",
      theme: "high-contrast",
      colorScheme: "dark",
      reducedMotion: true,
      online: false,
    });
  });

  it("rejects malformed and oversized client data", () => {
    for (const patch of [
      { userAgent: "x".repeat(513) },
      { timezone: "a\nb" },
      { viewportWidth: -1 },
      { screenHeight: Infinity },
      { pixelRatio: NaN },
      { previousRoute: "clubs/abc" },
      { previousRoute: "/clubs/abc?token=secret" },
      { previousRoute: "/clubs/abc#section" },
      { previousRoute: "/clubs/../admin" },
      { previousRoute: "/clubs//settings" },
      { previousRoute: `/${"a".repeat(200)}` },
      { theme: "Custom Theme!" },
    ]) {
      expect(() => validateFeedbackMetadata({ ...metadata, ...patch })).toThrow("Invalid feedback diagnostics");
    }
  });
});
