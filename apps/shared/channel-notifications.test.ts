import { describe, expect, test } from "vitest";
import {
  channelModeLevels,
  channelNotificationMode,
  formatMuteRemaining,
  mutedChannels,
  typingLabel,
  type ChannelNotificationMode,
  type ChannelPreference,
} from "./channel-notifications";
import { channelMuteScopeKey, channelScopeKey } from "./notifications";

const row = (over: Partial<ChannelPreference>): ChannelPreference => ({
  category: "CLUB_CHANNEL_MESSAGE",
  scopeKey: channelScopeKey("a"),
  enabled: true,
  level: "PUSH",
  isMuted: false,
  mutedUntil: null,
  ...over,
});

describe("channel notification mode", () => {
  test("is the club default without a stored choice for this channel", () => {
    expect(channelNotificationMode([], "a")).toBe("default");
    expect(channelNotificationMode([row({ scopeKey: channelScopeKey("b") })], "a")).toBe("default");
    expect(channelNotificationMode([row({ scopeKey: channelMuteScopeKey("a"), isMuted: true })], "a")).toBe("default");
  });

  test.each<Exclude<ChannelNotificationMode, "default">>(["all", "mentions", "nothing"])(
    "reads back %s from what it stores",
    (mode) => {
      const stored = channelModeLevels(mode).map((level) => row(level));
      expect(channelNotificationMode(stored, "a")).toBe(mode);
    },
  );
});

describe("muted channels", () => {
  test("lists open-ended and running mutes, not lapsed ones", () => {
    const muted = mutedChannels(
      [
        row({ scopeKey: channelMuteScopeKey("a"), isMuted: true }),
        row({ scopeKey: channelMuteScopeKey("b"), isMuted: true, mutedUntil: 2_000 }),
        row({ scopeKey: channelMuteScopeKey("c"), isMuted: true, mutedUntil: 500 }),
        row({ scopeKey: channelMuteScopeKey("d"), isMuted: false }),
      ],
      1_000,
    );
    expect([...muted]).toEqual([["a", null], ["b", 2_000]]);
  });

  test("shortens the time left", () => {
    expect(formatMuteRemaining(30_000, 0)).toBe("1m");
    expect(formatMuteRemaining(3 * 3_600_000, 0)).toBe("3h");
    expect(formatMuteRemaining(72 * 3_600_000, 0)).toBe("3d");
  });
});

test("typing label names two people at most", () => {
  expect(typingLabel([])).toBeNull();
  expect(typingLabel(["Ana"])).toBe("Ana is typing…");
  expect(typingLabel(["Ana", "Ben"])).toBe("Ana and Ben are typing…");
  expect(typingLabel(["Ana", "Ben", "Cy"])).toBe("Ana and Ben and others are typing…");
});
