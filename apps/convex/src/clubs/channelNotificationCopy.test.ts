import { describe, expect, test } from "vitest";
import {
  channelNotificationTitle,
} from "./channelNotificationCopy";

describe("club channel notification copy", () => {

  test("formats partial names and keeps a safe fallback", () => {
    expect(
      channelNotificationTitle({
        authorName: "",
        channelName: "general",
        kind: "MESSAGE",
      }),
    ).toBe("Club member in #general");
  });
});
