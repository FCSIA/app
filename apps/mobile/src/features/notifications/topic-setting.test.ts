import { describe, expect, it } from "vitest";
import { withTopicSetting } from "./topic-setting";

describe("withTopicSetting", () => {
  it("adds a topic that was never changed, then switches it back", () => {
    const off = withTopicSetting([], "EVENT", false);
    expect(off).toHaveLength(1);
    expect(off[0]).toMatchObject({ category: "EVENT", enabled: false, level: "OFF" });
    const on = withTopicSetting(off, "EVENT", true);
    expect(on).toHaveLength(1);
    expect(on[0]).toMatchObject({ enabled: true, level: "PUSH" });
  });
  it("does not touch a locked topic or one channel’s own setting", () => {
    const [topic] = withTopicSetting([], "EVENT", true);
    const locked = { ...topic, locked: true };
    const channel = { ...topic, scopeKey: "channel:c1" };
    const next = withTopicSetting([locked, channel], "EVENT", false);
    expect(next).toEqual([locked, channel]);
  });
});
